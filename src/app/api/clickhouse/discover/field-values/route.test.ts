import { describe, expect, it, mock, beforeEach } from "bun:test";
import { NextResponse } from "next/server";

// Mock dependencies
const mockGetSession = mock();
const mockGetUserConfig = mock();
const mockCreateClient = mock();
const mockQuery = mock();

// Spread the real exports so other test files (mock.module is process-wide
// in Bun) still get every symbol from @/lib/auth.
const realAuth = await import("@/lib/auth");

mock.module("@/lib/auth", () => ({
  ...realAuth,
  getSession: mockGetSession,
  requireAuth: async () => {
    const session = await mockGetSession();
    if (!session.isLoggedIn || !session.user) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 },
      );
    }
    return { session, config: mockGetUserConfig() };
  },
}));

mock.module("@/lib/clickhouse", () => ({
  createClient: mockCreateClient,
  isClickHouseError: (e: unknown) =>
    (e as { name?: string })?.name === "ClickHouseError",
}));

mock.module("@/lib/clickhouse/cluster", () => ({
  getClusterName: () => Promise.resolve("default_cluster"),
}));

const { GET } = await import("./route");

const fvReq = (filter: string) =>
  new Request(
    `http://localhost/api/clickhouse/discover/field-values?database=d&table=t&column=level&filter=${encodeURIComponent(filter)}`,
  );

describe("Field Values API Route", () => {
  beforeEach(() => {
    mockGetSession.mockReset();
    mockGetUserConfig.mockReset();
    mockCreateClient.mockReset();
    mockQuery.mockReset();
    mockQuery.mockResolvedValue({ data: [] });

    mockGetSession.mockResolvedValue({
      isLoggedIn: true,
      user: { username: "testuser" },
    });

    mockGetUserConfig.mockReturnValue({
      host: "localhost",
      username: "testuser",
      clusterId: "default",
    });

    mockCreateClient.mockReturnValue({
      query: mockQuery,
    });
  });

  it("returns 401 if not authenticated", async () => {
    mockGetSession.mockResolvedValue({ isLoggedIn: false });
    const res = await GET(fvReq("level = 'error'"));
    expect(res.status).toBe(401);
  });

  it("returns 400 if database, table, or column missing", async () => {
    const res = await GET(
      new Request(
        "http://localhost/api/clickhouse/discover/field-values?database=d&table=t",
      ),
    );
    expect(res.status).toBe(400);
  });

  it("returns values for a valid filter", async () => {
    mockQuery.mockResolvedValueOnce({ data: [{ engine: "MergeTree" }] }); // getTableEngine
    mockQuery.mockResolvedValueOnce({
      data: [
        { value: "error", count: 10 },
        { value: "info", count: 5 },
      ],
    });

    const res = await GET(fvReq("level = 'error'"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data).toEqual([
      { value: "error", count: 10 },
      { value: "info", count: 5 },
    ]);
  });

  it("rejects a filter with a comment", async () => {
    const res = await GET(fvReq("a = 1 -- x"));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.success).toBe(false);
    expect(json.error).toContain("Invalid filter");
    expect(
      mockQuery.mock.calls.every(([sql]) => !String(sql).includes("--")),
    ).toBe(true);
  });

  it("rejects a filter with multiple statements", async () => {
    const res = await GET(fvReq("a = 1; DROP TABLE t"));
    expect(res.status).toBe(400);
    expect(
      mockQuery.mock.calls.every(([sql]) => !String(sql).includes("DROP")),
    ).toBe(true);
  });

  it("rejects a filter with a dangerous keyword", async () => {
    const res = await GET(fvReq("a = 1 AND 1 = 0; ALTER TABLE t DELETE"));
    expect(res.status).toBe(400);
  });
});
