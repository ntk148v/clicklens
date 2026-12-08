import { beforeEach, describe, expect, it, mock } from "bun:test";
import { NextResponse } from "next/server";

const checkPermission = mock();
const query = mock();
mock.module("@/lib/auth", () => ({
  checkPermission,
  getSession: async () => ({ isLoggedIn: true, user: { username: "u" } }),
  getSessionLensConfig: async () => ({ host: "h", username: "u", password: "p" }),
}));
mock.module("@/lib/clickhouse", () => ({
  createClient: () => ({ query }),
  isLensUserConfigured: () => true,
  isClickHouseError: () => false,
}));
mock.module("@/lib/clickhouse/cluster", () => ({ getClusterName: async () => undefined }));
const { GET } = await import("./route");

describe("running queries preview", () => {
  beforeEach(() => {
    checkPermission.mockReset();
    query.mockReset();
    checkPermission.mockResolvedValue(null);
    query.mockResolvedValue({ data: [] });
  });

  it("bounds the preview while keeping the full endpoint unbounded", async () => {
    expect((await GET(new Request("http://localhost/api?preview=1"))).status).toBe(200);
    expect(query.mock.calls[0][0]).toMatch(/LIMIT 5\b/);
    expect((await GET(new Request("http://localhost/api"))).status).toBe(200);
    expect(query.mock.calls[1][0]).not.toMatch(/LIMIT 5\b/);
  });

  it("requires permission before executing a preview", async () => {
    checkPermission.mockResolvedValue(NextResponse.json({ success: false }, { status: 403 }));
    expect((await GET(new Request("http://localhost/api?preview=1"))).status).toBe(403);
    expect(query).not.toHaveBeenCalled();
  });
});
