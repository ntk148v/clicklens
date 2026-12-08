import { describe, it, expect, mock, beforeEach, afterEach } from "bun:test";
import { NextRequest } from "next/server";

const version = mock();
const close = mock();
const createUncachedClient = mock();

mock.module("@/lib/clickhouse", () => ({
  isLensUserConfigured: () => true,
  isClusterConfigured: () => true,
  getDefaultClusterId: () => "c1",
  getUserConfig: () => ({
    host: "h",
    port: 8123,
    username: "u",
    password: "p",
    secure: false,
    verifySsl: true,
  }),
  createUncachedClient,
}));

mock.module("next/headers", () => ({
  cookies: async () => ({}),
}));

mock.module("iron-session", () => ({
  getIronSession: async () => ({
    save: async () => {},
    destroy: () => {},
  }),
}));

mock.module("@/lib/auth/csrf", () => ({
  generateCsrfToken: async () => "t",
}));

mock.module("@/lib/auth/storage", () => ({
  createSession: () => "sid",
  destroySession: () => {},
}));

import { clearAllRateLimits } from "@/lib/cache/rate-limit";
import { POST } from "./route";

function req(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/login", () => {
  let originalProxyEnv: string | undefined;

  beforeEach(() => {
    originalProxyEnv = process.env.TRUST_PROXY_HEADERS;
    clearAllRateLimits();
    version.mockReset();
    close.mockReset();
    close.mockResolvedValue(undefined);
    createUncachedClient.mockReset();
    createUncachedClient.mockReturnValue({ version, close });
  });

  afterEach(() => {
    if (originalProxyEnv !== undefined) {
      process.env.TRUST_PROXY_HEADERS = originalProxyEnv;
    } else {
      delete process.env.TRUST_PROXY_HEADERS;
    }
  });

  it("returns 401 when ClickHouse rejects the credentials", async () => {
    version.mockRejectedValue(
      Object.assign(new Error("Authentication failed"), { code: "516" }),
    );
    const res = await POST(req({ username: "u", password: "bad" }));
    expect(res.status).toBe(401);
    expect(close).toHaveBeenCalled();
  });

  it("returns 503 when ClickHouse is unreachable", async () => {
    version.mockRejectedValue(new Error("connect ECONNREFUSED"));
    expect((await POST(req({ username: "u", password: "p" }))).status).toBe(
      503,
    );
    expect(close).toHaveBeenCalled();
  });

  it("logs in and returns the version", async () => {
    version.mockResolvedValue("25.12.1");
    const body = await (
      await POST(req({ username: "u", password: "p" }))
    ).json();
    expect(body).toMatchObject({
      success: true,
      version: "25.12.1",
      csrfToken: "t",
    });
    expect(createUncachedClient.mock.calls[0][1]).toEqual({
      requestTimeoutMs: 10_000,
    });
  });

  it("does not change the response when close fails", async () => {
    version.mockResolvedValue("25.12.1");
    close.mockRejectedValue(new Error("close failed"));
    const res = await POST(req({ username: "u", password: "p" }));
    expect(res.status).toBe(200);
  });

  it("does not lock a username for other clients after failed attempts", async () => {
    version.mockRejectedValue(
      Object.assign(new Error("auth"), { code: "516" }),
    );
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await POST(
        req(
          { username: "victim", password: `p${i}` },
          { "user-agent": `ua-${i}` },
        ),
      );
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(401);
    version.mockResolvedValue("25.12.1");
    expect((await POST(req({ username: "victim", password: "correct" }, { "user-agent": "victim-browser" }))).status).toBe(200);
  });

  it("ignores a spoofed x-forwarded-for when proxy headers are not trusted", async () => {
    delete process.env.TRUST_PROXY_HEADERS;
    version.mockRejectedValue(
      Object.assign(new Error("auth"), { code: "516" }),
    );
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await POST(
        req(
          { username: `u${i}`, password: "p" },
          { "x-forwarded-for": `9.9.9.${i}` },
        ),
      );
      statuses.push(res.status);
    }
    expect(statuses[5]).toBe(429);
  });
});
