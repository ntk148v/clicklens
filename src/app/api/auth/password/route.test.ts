import { describe, it, expect, mock, beforeEach } from "bun:test";
import { NextRequest } from "next/server";

const admin = { command: mock() };
const probe = { query: mock(), close: mock() };

mock.module("@/lib/auth", () => ({
  getSession: async () => ({
    isLoggedIn: true,
    sessionId: "s1",
    user: { username: "alice", clusterId: "c1" },
  }),
  getSessionLensConfig: async () => ({ clusterId: "c1", host: "h" }),
}));
mock.module("@/lib/auth/csrf", () => ({ requireCsrf: async () => null }));
mock.module("@/lib/auth/storage", () => ({
  updateSessionPassword: async () => {},
}));
mock.module("@/lib/clickhouse", () => ({
  getUserConfig: () => ({ host: "h" }),
  createClient: () => admin,
  createUncachedClient: () => probe,
}));
mock.module("@/lib/clickhouse/cluster", () => ({
  getClusterName: async () => undefined,
}));

import { POST } from "./route";
import { clearAllRateLimits } from "@/lib/cache/rate-limit";

function req(body: Record<string, string>) {
  return new NextRequest("http://localhost/api/auth/password", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/password", () => {
  beforeEach(() => {
    clearAllRateLimits();
    admin.command.mockReset();
    admin.command.mockResolvedValue(undefined);
    probe.query.mockReset();
    probe.close.mockReset();
    probe.close.mockResolvedValue(undefined);
  });

  it("rejects a wrong current password", async () => {
    probe.query.mockRejectedValue(new Error("Code: 516. Authentication failed"));
    const res = await POST(req({ currentPassword: "wrong", newPassword: "newpass123" }));
    expect(res.status).toBe(401);
    expect(admin.command).not.toHaveBeenCalled();
    expect(probe.close).toHaveBeenCalled();
  });

  it("changes the password when the current password is valid", async () => {
    probe.query.mockResolvedValue({ data: [{ "1": 1 }] });
    const res = await POST(req({ currentPassword: "right", newPassword: "newpass123" }));
    expect(res.status).toBe(200);
    expect(admin.command.mock.calls[0][0]).toContain("IDENTIFIED BY 'newpass123'");
  });

  it("preserves successful verification if closing the probe fails", async () => {
    probe.query.mockResolvedValue({ data: [{ "1": 1 }] });
    probe.close.mockRejectedValue(new Error("close failed"));
    expect((await POST(req({ currentPassword: "right", newPassword: "newpass123" }))).status).toBe(200);
  });

  it("preserves the incorrect-password response if closing the probe fails", async () => {
    probe.query.mockRejectedValue(new Error("authentication failed"));
    probe.close.mockRejectedValue(new Error("close failed"));
    expect((await POST(req({ currentPassword: "wrong", newPassword: "newpass123" }))).status).toBe(401);
  });
});
