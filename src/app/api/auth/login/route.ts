/**
 * API route for logging in with ClickHouse credentials
 * POST /api/auth/login
 *
 * Connection details (host, port, protocol) come from environment.
 * Only username/password are provided by the user.
 *
 * Rate limited to 5 attempts per IP per minute and 10 attempts per username
 * per 15 minutes to prevent brute-force attacks.
 */

import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getIronSession } from "iron-session";
import { sessionOptions, type SessionData } from "@/lib/auth/session";
import { checkRateLimit, getClientIdentifier } from "@/lib/auth/rate-limit";
import { createSession, destroySession } from "@/lib/auth/storage";
import { generateCsrfToken } from "@/lib/auth/csrf";
import {
  getUserConfig,
  createUncachedClient,
  isLensUserConfigured,
  isClusterConfigured,
  getDefaultClusterId,
} from "@/lib/clickhouse";

export interface LoginRequest {
  username: string;
  password: string;
  /** Optional cluster ID from CLICKHOUSE_CLUSTERS. When omitted, falls back to legacy "default" cluster. */
  clusterId?: string;
}

export interface LoginResponse {
  success: boolean;
  version?: string;
  error?: string;
  retryAfter?: number;
  csrfToken?: string;
}

export async function POST(
  request: NextRequest,
): Promise<NextResponse<LoginResponse>> {
  try {
    // Rate limiting check - 5 attempts per minute per IP
    const clientIp = getClientIdentifier(request);
    const rateLimit = await checkRateLimit(`login:ip:${clientIp}`, {
      maxRequests: 5,
      windowMs: 60000,
    });

    if (!rateLimit.success) {
      const retryAfterSeconds = Math.ceil(rateLimit.resetIn / 1000);
      return NextResponse.json(
        {
          success: false,
          error: `Too many login attempts. Please try again in ${retryAfterSeconds} seconds.`,
          retryAfter: retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfterSeconds),
          },
        },
      );
    }

    // Check if server is configured
    if (!isLensUserConfigured()) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Server not configured. Set CLICKHOUSE_CLUSTERS.",
        },
        { status: 500 },
      );
    }

    const body: LoginRequest = await request.json();

    const clusterId = body.clusterId || getDefaultClusterId() || "default";

    // Validate clusterId early
    if (!isClusterConfigured(clusterId)) {
      return NextResponse.json(
        { success: false, error: "Selected cluster is not configured" },
        { status: 400 },
      );
    }

    if (!body.username) {
      return NextResponse.json(
        { success: false, error: "Username is required" },
        { status: 400 },
      );
    }

    const MAX_USERNAME_LENGTH = 256;
    const MAX_PASSWORD_LENGTH = 1024;

    if (body.username.length > MAX_USERNAME_LENGTH) {
      return NextResponse.json(
        { success: false, error: "Username is too long" },
        { status: 400 },
      );
    }

    if (body.password && body.password.length > MAX_PASSWORD_LENGTH) {
      return NextResponse.json(
        { success: false, error: "Password is too long" },
        { status: 400 },
      );
    }

    // Per-username limit, independent of client IP and headers
    const userLimit = await checkRateLimit(
      `login:user:${clusterId}:${body.username}`,
      { maxRequests: 10, windowMs: 900000 },
    );
    if (!userLimit.success) {
      const retryAfterSeconds = Math.ceil(userLimit.resetIn / 1000);
      return NextResponse.json(
        {
          success: false,
          error: `Too many login attempts. Please try again in ${retryAfterSeconds} seconds.`,
          retryAfter: retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSeconds) },
        },
      );
    }

    // Get config with user credentials
    const config = getUserConfig(clusterId, {
      username: body.username,
      password: body.password || "",
    });

    if (!config) {
      return NextResponse.json(
        { success: false, error: "Server connection not configured" },
        { status: 500 },
      );
    }

    // Test the credentials through the ClickHouse client (honors TLS options)
    let version: string;
    const client = createUncachedClient(config, { requestTimeoutMs: 10_000 });
    try {
      version = (await client.version()).trim();
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code === "516") {
        console.error("ClickHouse authentication failed");
        return NextResponse.json(
          { success: false, error: "Invalid credentials" },
          { status: 401 },
        );
      }
      console.error("ClickHouse connection failed:", error);
      return NextResponse.json(
        {
          success: false,
          error: "Connection failed. Please verify the server is reachable.",
        },
        { status: 503 },
      );
    } finally {
      await client.close().catch(() => {});
    }

    // Store only user credentials in session
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions,
    );

    // SECURITY FIX: Prevent session fixation attacks
    // Destroy any existing session before creating a new one
    if (session.sessionId) {
      destroySession(session.sessionId);
    }
    session.destroy();

    // Store credentials in server-side session with fresh session ID
    const sessionId = createSession({
      username: body.username,
      password: body.password || "",
      host: config.host,
      database: config.database || "default",
      clusterId,
    });

    session.isLoggedIn = true;
    session.sessionId = sessionId;

    // Clear legacy user object if present
    session.user = undefined;

    await session.save();

    const csrfToken = await generateCsrfToken();

    return NextResponse.json({
      success: true,
      version,
      csrfToken,
    });
  } catch (error) {
    console.error("Login error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Connection failed. Please verify the server is reachable.",
      },
      { status: 500 },
    );
  }
}
