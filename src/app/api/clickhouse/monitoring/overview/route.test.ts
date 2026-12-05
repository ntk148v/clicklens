import { describe, expect, it, mock, beforeEach } from "bun:test";
import { NextRequest } from "next/server";

// Mock dependencies
const mockGetSessionClickHouseConfig = mock();
const mockCreateClient = mock();
const mockQuery = mock();
const mockCacheGet = mock();
const mockCacheSet = mock();

// Spread the real exports so other test files (mock.module is process-wide
// in Bun) still get every symbol from @/lib/auth.
const realAuth = await import("@/lib/auth");

mock.module("@/lib/auth", () => ({
  ...realAuth,
  getSessionClickHouseConfig: mockGetSessionClickHouseConfig,
}));

mock.module("@/lib/clickhouse", () => ({
  createClient: mockCreateClient,
  isClickHouseError: (e: unknown) =>
    (e as { name?: string })?.name === "ClickHouseError",
}));

mock.module("@/lib/clickhouse/cluster", () => ({
  getClusterName: () => Promise.resolve("default_cluster"),
}));

mock.module("@/lib/cache", () => ({
  monitoringCache: {
    get: mockCacheGet,
    set: mockCacheSet,
  },
}));

const { GET } = await import("./route");

const ovReq = (query = "") =>
  new NextRequest(`http://localhost/api/clickhouse/monitoring/overview${query}`);

const emptyRows = { data: [] as unknown[] };

describe("Monitoring Overview API Route", () => {
  beforeEach(() => {
    mockGetSessionClickHouseConfig.mockReset();
    mockCreateClient.mockReset();
    mockQuery.mockReset();
    mockCacheGet.mockReset();
    mockCacheSet.mockReset();

    mockGetSessionClickHouseConfig.mockResolvedValue({
      host: "localhost",
      username: "testuser",
      clusterId: "default",
    });

    mockQuery.mockResolvedValue(emptyRows);
    mockCacheGet.mockResolvedValue(null);

    mockCreateClient.mockReturnValue({
      query: mockQuery,
    });
  });

  it("returns 401 if not authenticated", async () => {
    mockGetSessionClickHouseConfig.mockResolvedValue(null);
    const res = await GET(ovReq());
    expect(res.status).toBe(401);
  });

  it("ignores the cluster query parameter", async () => {
    await GET(ovReq("?cluster=evil'"));
    expect(
      mockQuery.mock.calls.every(([sql]) => !String(sql).includes("evil")),
    ).toBe(true);
  });

  it("queries the cluster detected from system.clusters", async () => {
    await GET(ovReq());
    const timeSeriesCalls = mockQuery.mock.calls.filter(([sql]) =>
      String(sql).includes("default_cluster"),
    );
    expect(timeSeriesCalls.length).toBeGreaterThan(0);
  });

  it("serves cached data without querying ClickHouse", async () => {
    mockCacheGet.mockResolvedValue({ server: { uptime: 1 } });
    const res = await GET(ovReq());
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.server.uptime).toBe(1);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});
