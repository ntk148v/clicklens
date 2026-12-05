/**
 * API route for logging out
 * POST /api/auth/logout
 */

import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getIronSession } from "iron-session";
import { requireCsrf, clearCsrfToken } from "@/lib/auth/csrf";
import { sessionOptions, type SessionData } from "@/lib/auth/session";
import { destroySession } from "@/lib/auth/storage";

export async function POST(request: NextRequest): Promise<NextResponse> {
  // 1. CSRF validation (double-submit cookie pattern)
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;

  // 2. Destroy the server-side session and the iron-session cookie
  const cookieStore = await cookies();
  const session = await getIronSession<SessionData>(
    cookieStore,
    sessionOptions,
  );

  if (session.sessionId) {
    destroySession(session.sessionId);
  }

  session.destroy();

  // 3. Clear the CSRF cookie
  await clearCsrfToken();

  return NextResponse.json({ success: true });
}
