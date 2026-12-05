import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";

const TEST_HOST = "permissions-test-host";
// Bun module mocks leak into later test files. The mocks below act only
// while this suite runs, and delegate to the real modules otherwise.
let active = false;
// Copy the exports: Bun patches the module namespace in place when mocked.
const realAuth = { ...(await import("@/lib/auth")) };
const realClickHouse = { ...(await import("@/lib/clickhouse")) };

mock.module("@/lib/clickhouse", () => ({
  ...realClickHouse,
  isLensUserConfigured: () => active || realClickHouse.isLensUserConfigured(),
  createClient: (config: { host: string }) => {
    if (config.host !== TEST_HOST) {
      return realClickHouse.createClient(
        config as Parameters<typeof realClickHouse.createClient>[0],
      );
    }
    return {
      query: async (sql: string) => ({
        data: sql.includes("system.role_grants")
          ? []
          : [{ name: "db1" }, { name: "system" }],
      }),
    };
  },
}));

mock.module("@/lib/auth", () => ({
  ...realAuth,
  getSessionClickHouseConfig: async () =>
    active
      ? { host: TEST_HOST, username: "analyst", password: "p" }
      : realAuth.getSessionClickHouseConfig(),
  getSessionLensConfig: async () =>
    active
      ? { host: TEST_HOST, username: "lens", password: "p" }
      : realAuth.getSessionLensConfig(),
  getUserPermissions: async () =>
    active ? new Set(["canDiscover"]) : realAuth.getUserPermissions(),
  getGlobalAccess: async (username: string) =>
    active
      ? { select: false, all: false }
      : realAuth.getGlobalAccess(username),
}));

const { GET } = await import("./route");

describe("GET /api/auth/permissions", () => {
  beforeAll(() => {
    active = true;
  });
  afterAll(() => {
    active = false;
  });

  it("reports the same permissions as checkPermission", async () => {
    const body = await (await GET()).json();
    expect(body.success).toBe(true);
    expect(body.permissions.canDiscover).toBe(true);
    expect(body.permissions.canManageUsers).toBe(false);
    expect(body.permissions.canExecuteQueries).toBe(false);
    expect(body.permissions.username).toBe("analyst");
    expect(body.permissions.accessibleDatabases).toEqual(["db1"]);
  });
});
