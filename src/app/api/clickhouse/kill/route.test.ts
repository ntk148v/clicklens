import { describe, expect, it, mock, beforeEach } from "bun:test";
import { NextRequest } from "next/server";
import { POST } from "./route";

// Mock dependencies
const mockGetSessionClickHouseConfig = mock();
const mockCheckPermission = mock();
const mockCreateClient = mock();
const mockKillQuery = mock<(queryId: string) => Promise<number>>();
const mockRequireCsrf = mock();
const mockCheckRateLimit = mock();
const mockGetClientIdentifier = mock();

mock.module("@/lib/auth", () => ({
  getSessionClickHouseConfig: mockGetSessionClickHouseConfig,
  checkPermission: mockCheckPermission,
}));

mock.module("@/lib/auth/csrf", () => ({
  requireCsrf: mockRequireCsrf,
}));

mock.module("@/lib/auth/rate-limit", () => ({
  checkRateLimit: mockCheckRateLimit,
  getClientIdentifier: mockGetClientIdentifier,
}));

mock.module("@/lib/clickhouse", () => ({
  createClient: mockCreateClient,
}));

const req = (body: unknown) =>
  new Request("http://localhost/api/clickhouse/kill", {
    method: "POST",
    body: JSON.stringify(body),
  }) as unknown as NextRequest;

describe("Kill API Route", () => {
  beforeEach(() => {
    mockGetSessionClickHouseConfig.mockReset();
    mockCheckPermission.mockReset();
    mockCreateClient.mockReset();
    mockKillQuery.mockReset();
    mockRequireCsrf.mockReset();
    mockCheckRateLimit.mockReset();
    mockGetClientIdentifier.mockReset();

    mockCheckRateLimit.mockResolvedValue({
      success: true,
      resetIn: 60000,
      remaining: 19,
    });
    mockGetClientIdentifier.mockReturnValue("id");
    mockRequireCsrf.mockResolvedValue(null);
    mockCheckPermission.mockResolvedValue(null);
    mockGetSessionClickHouseConfig.mockResolvedValue({
      host: "localhost",
      username: "testuser",
    });
    mockCreateClient.mockReturnValue({ killQuery: mockKillQuery });
  });

  it("kills the exact query id it receives", async () => {
    mockKillQuery.mockResolvedValue(1);
    const res = await POST(req({ queryId: "abc" }));
    expect(mockKillQuery).toHaveBeenCalledWith("abc");
    expect(res.status).toBe(200);
  });

  it("returns 404 when no query matched", async () => {
    mockKillQuery.mockResolvedValue(0);
    const res = await POST(req({ queryId: "gone" }));
    expect(res.status).toBe(404);
  });

  it("returns 400 when query id is missing", async () => {
    const res = await POST(req({}));
    expect(res.status).toBe(400);
  });
});
