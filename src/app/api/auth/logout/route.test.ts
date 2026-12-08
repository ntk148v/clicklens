import { describe, it, expect, mock, beforeEach } from "bun:test";
import { NextRequest, NextResponse } from "next/server";

const requireCsrf = mock();
const destroySession = mock();
const clearCsrfToken = mock();

// Self-contained mocks: other suites (e.g. login) mock these modules too,
// so spreading "real" exports here would inherit their stubs.
mock.module("@/lib/auth/csrf", () => ({
  CSRF_COOKIE_NAME: "clicklens-csrf",
  CSRF_HEADER_NAME: "x-csrf-token",
  generateCsrfToken: mock(async () => "t"),
  validateCsrfToken: mock(async () => true),
  requireCsrf,
  clearCsrfToken,
}));

mock.module("@/lib/auth/storage", () => ({
  createSession: mock(() => "sid"),
  getSessionUser: mock(() => null),
  updateSessionPassword: mock(() => true),
  destroySession,
  getActiveSessionCount: mock(() => 0),
  clearAllSessions: mock(() => {}),
}));

mock.module("next/headers", () => ({
  cookies: async () => ({}),
}));

mock.module("iron-session", () => ({
  getIronSession: async () => ({
    sessionId: "sid",
    destroy: () => {},
  }),
}));

import { POST } from "./route";

describe("POST /api/auth/logout", () => {
  beforeEach(() => {
    requireCsrf.mockReset();
    destroySession.mockReset();
    clearCsrfToken.mockReset();
  });

  it("returns 403 without a CSRF token", async () => {
    requireCsrf.mockResolvedValue(
      NextResponse.json(
        { success: false, error: "Invalid or missing CSRF token" },
        { status: 403 },
      ),
    );
    const response = await POST(
      new NextRequest("http://localhost/api/auth/logout", { method: "POST" }),
    );
    expect(response.status).toBe(403);
    expect(destroySession).not.toHaveBeenCalled();
    expect(clearCsrfToken).not.toHaveBeenCalled();
  });

  it("clears the session and the CSRF cookie", async () => {
    requireCsrf.mockResolvedValue(null);
    const response = await POST(
      new NextRequest("http://localhost/api/auth/logout", { method: "POST" }),
    );
    expect(response.status).toBe(200);
    expect(destroySession).toHaveBeenCalled();
    expect(clearCsrfToken).toHaveBeenCalled();
  });
});
