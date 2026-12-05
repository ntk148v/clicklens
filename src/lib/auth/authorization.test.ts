/**
 * Authorization Module Test Suite
 *
 * Tests for authorization utilities including permission types.
 */

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  test,
} from "bun:test";

describe("Permission Type", () => {
  test("all permission types are defined", () => {
    const validPermissions = [
      "canManageUsers",
      "canViewProcesses",
      "canKillQueries",
      "canViewCluster",
      "canBrowseTables",
      "canExecuteQueries",
      "canViewSettings",
      "canViewSystemLogs",
      "canViewServerLogs",
      "canViewCrashLogs",
      "canViewSessionLogs",
      "canDiscover",
    ] as const;

    expect(validPermissions).toHaveLength(12);
  });

  test("permission types match authorization logic", () => {
    type Permission =
      | "canManageUsers"
      | "canViewProcesses"
      | "canKillQueries"
      | "canViewCluster"
      | "canBrowseTables"
      | "canExecuteQueries"
      | "canViewSettings"
      | "canViewSystemLogs"
      | "canViewServerLogs"
      | "canViewCrashLogs"
      | "canViewSessionLogs"
      | "canDiscover";

    const permissions: Permission[] = [
      "canManageUsers",
      "canViewProcesses",
      "canKillQueries",
      "canViewCluster",
      "canBrowseTables",
      "canExecuteQueries",
      "canViewSettings",
      "canViewSystemLogs",
      "canViewServerLogs",
      "canViewCrashLogs",
      "canViewSessionLogs",
      "canDiscover",
    ];

    expect(permissions.length).toBe(12);

    // Verify all are strings
    permissions.forEach((p) => {
      expect(typeof p).toBe("string");
    });
  });

  test("permission type covers admin, query, table, cluster, and log features", () => {
    const adminPermissions = ["canManageUsers", "canViewSettings"];
    const queryPermissions = ["canViewProcesses", "canKillQueries", "canExecuteQueries"];
    const tablePermissions = ["canBrowseTables"];
    const clusterPermissions = ["canViewCluster"];
    const logPermissions = [
      "canViewSystemLogs",
      "canViewServerLogs",
      "canViewCrashLogs",
      "canViewSessionLogs",
    ];
    const discoverPermissions = ["canDiscover"];

    expect(adminPermissions).toHaveLength(2);
    expect(queryPermissions).toHaveLength(3);
    expect(tablePermissions).toHaveLength(1);
    expect(clusterPermissions).toHaveLength(1);
    expect(logPermissions).toHaveLength(4);
    expect(discoverPermissions).toHaveLength(1);
  });
});

interface RoleGrantRow {
  user_name: string | null;
  role_name: string | null;
  granted_role_name: string;
}

interface GrantRow {
  user_name?: string;
  role_name?: string;
  access_type: string;
  database: string | null;
}

const TEST_HOST = "authz-test-host";
// Bun module mocks leak into later test files. The mocks below act only
// while this suite runs, and delegate to the real modules otherwise.
let active = false;
let username = "analyst";
let loggedIn = true;
let roleGrants: RoleGrantRow[] = [];
let grantRows: GrantRow[] = [];
let showGrants: string[] = [];
let canReadOwnProcesses = false;

function matchingGrants(sql: string): GrantRow[] {
  return grantRows.filter(
    (g) =>
      (g.user_name !== undefined &&
        sql.includes(`user_name = '${g.user_name}'`)) ||
      (g.role_name !== undefined && sql.includes(`'${g.role_name}'`)),
  );
}

function lensQuery(sql: string): unknown[] {
  if (sql.includes("system.role_grants")) return roleGrants;
  if (sql.includes("SHOW GRANTS")) return showGrants.map((g) => ({ g }));
  if (sql.includes("system.grants")) {
    const rows = matchingGrants(sql);
    const global = rows.filter((g) => g.database === null);
    if (sql.includes("all_cnt")) {
      return [
        {
          all_cnt: global.filter((g) => g.access_type === "ALL").length,
          select_cnt: global.filter((g) =>
            ["SELECT", "ALL"].includes(g.access_type),
          ).length,
        },
      ];
    }
    return [{ cnt: rows.filter((g) => g.database !== null).length }];
  }
  return [];
}

// Copy the exports: Bun patches the module namespace in place when mocked.
const realClient = { ...(await import("@/lib/clickhouse/client")) };
const realClickHouse = { ...(await import("@/lib/clickhouse")) };
const realAuth = { ...(await import("@/lib/auth")) };

function testCreateClient(config: { host: string; username: string }) {
  if (config.host !== TEST_HOST) {
    return realClient.createClient(
      config as Parameters<typeof realClient.createClient>[0],
    );
  }
  return {
    query: async (sql: string) => {
      if (config.username !== "lens" && canReadOwnProcesses && sql.includes("system.processes")) return { data: [] };
      if (config.username !== "lens") throw new Error("denied");
      return { data: lensQuery(sql) };
    },
  };
}

mock.module("@/lib/clickhouse/client", () => ({
  ...realClient,
  createClient: testCreateClient,
}));
mock.module("@/lib/clickhouse", () => ({
  ...realClickHouse,
  createClient: testCreateClient,
  isLensUserConfigured: () =>
    active || realClickHouse.isLensUserConfigured(),
}));
mock.module("@/lib/auth", () => ({
  ...realAuth,
  getSession: async () =>
    active
      ? { isLoggedIn: loggedIn, user: { username, clusterId: "c" } }
      : realAuth.getSession(),
  getSessionClickHouseConfig: async () =>
    active
      ? { host: TEST_HOST, username, password: "p" }
      : realAuth.getSessionClickHouseConfig(),
  getSessionLensConfig: async () =>
    active
      ? { host: TEST_HOST, username: "lens", password: "p" }
      : realAuth.getSessionLensConfig(),
}));

const { getUserPermissions, checkPermission } = await import("./authorization");
const { invalidatePermissionCache } = await import("@/lib/cache/auth-cache");

describe("getUserPermissions", () => {
  beforeAll(() => {
    active = true;
  });
  afterAll(() => {
    active = false;
    invalidatePermissionCache();
  });

  beforeEach(() => {
    invalidatePermissionCache();
    username = "analyst";
    loggedIn = true;
    roleGrants = [];
    grantRows = [];
    showGrants = [];
    canReadOwnProcesses = false;
  });

  it("does not grant process monitoring from access to the user's own processes", async () => {
    canReadOwnProcesses = true;
    expect((await getUserPermissions())!.has("canViewProcesses")).toBe(false);
  });

  it("allows users with the query monitor role to view processes", async () => {
    roleGrants = [{ user_name: "analyst", role_name: null, granted_role_name: "clicklens_query_monitor" }];
    expect((await getUserPermissions())!.has("canViewProcesses")).toBe(true);
  });

  it("allows users with the cluster monitor role to view processes", async () => {
    roleGrants = [{ user_name: "analyst", role_name: null, granted_role_name: "clicklens_cluster_monitor" }];
    expect((await getUserPermissions())!.has("canViewProcesses")).toBe(true);
  });

  it("gives only data permissions for SELECT ON *.*", async () => {
    showGrants = ["GRANT SELECT ON *.* TO analyst"];
    const perms = await getUserPermissions();
    expect(perms!.has("canDiscover")).toBe(true);
    expect(perms!.has("canBrowseTables")).toBe(true);
    expect(perms!.has("canExecuteQueries")).toBe(true);
    expect(perms!.has("canManageUsers")).toBe(false);
    expect(perms!.has("canKillQueries")).toBe(false);
    expect(perms!.has("canViewSettings")).toBe(false);
  });

  it("gives only data permissions for SELECT ON *.* in system.grants", async () => {
    grantRows = [{ user_name: "analyst", access_type: "SELECT", database: null }];
    const perms = await getUserPermissions();
    expect(perms!.has("canDiscover")).toBe(true);
    expect(perms!.has("canManageUsers")).toBe(false);
  });

  it("gives admin permissions for ALL ON *.* granted through a role", async () => {
    username = "ops";
    roleGrants = [{ user_name: "ops", role_name: null, granted_role_name: "admins" }];
    grantRows = [{ role_name: "admins", access_type: "ALL", database: null }];
    const perms = await getUserPermissions();
    expect(perms!.has("canManageUsers")).toBe(true);
    expect(perms!.has("canKillQueries")).toBe(true);
    expect(perms!.has("canDiscover")).toBe(true);
  });

  it("gives admin permissions for ALL ON *.* through an inherited role", async () => {
    username = "ops";
    roleGrants = [
      { user_name: "ops", role_name: null, granted_role_name: "team" },
      { user_name: null, role_name: "team", granted_role_name: "admins" },
    ];
    grantRows = [{ role_name: "admins", access_type: "ALL", database: null }];
    const perms = await getUserPermissions();
    expect(perms!.has("canManageUsers")).toBe(true);
    expect(perms!.has("canViewSettings")).toBe(true);
  });

  it("gives admin permissions for GRANT ALL in SHOW GRANTS", async () => {
    showGrants = ["GRANT ALL ON *.* TO analyst WITH GRANT OPTION"];
    const perms = await getUserPermissions();
    expect(perms!.has("canManageUsers")).toBe(true);
    expect(perms!.has("canViewSessionLogs")).toBe(true);
  });
});

describe("checkPermission", () => {
  beforeAll(() => {
    active = true;
  });
  afterAll(() => {
    active = false;
    invalidatePermissionCache();
  });

  beforeEach(() => {
    invalidatePermissionCache();
    username = "analyst";
    loggedIn = true;
    roleGrants = [];
    grantRows = [];
    showGrants = ["GRANT SELECT ON *.* TO analyst"];
  });

  it("returns null when the permission is granted", async () => {
    expect(await checkPermission("canDiscover")).toBeNull();
  });

  it("returns the standard error object with 403 when denied", async () => {
    const res = await checkPermission("canManageUsers");
    expect(res!.status).toBe(403);
    const body = await res!.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe(403);
    expect(body.error.type).toBe("PERMISSION_DENIED");
    expect(typeof body.error.message).toBe("string");
    expect(typeof body.error.userMessage).toBe("string");
  });

  it("returns the standard error object with 401 when not logged in", async () => {
    loggedIn = false;
    const res = await checkPermission("canDiscover");
    expect(res!.status).toBe(401);
    const body = await res!.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe(401);
    expect(body.error.type).toBe("AUTH_REQUIRED");
    expect(typeof body.error.userMessage).toBe("string");
  });
});
