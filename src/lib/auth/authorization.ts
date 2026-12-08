/**
 * Authorization utilities for API routes
 *
 * Provides permission checking for protected endpoints.
 * Uses the same permission logic as /api/auth/permissions.
 */

import { NextResponse } from "next/server";
import { getSession, getSessionClickHouseConfig, getSessionLensConfig } from "./index";
import {
  createClient,
  isLensUserConfigured,
} from "@/lib/clickhouse";
import { escapeSqlString } from "@/lib/clickhouse/utils";
import {
  getGlobalGrantsViaShowGrants,
  probeUserDatabaseAccess,
  probeUserTableAccess,
} from "@/lib/clickhouse/grants";
import {
  getCachedPermissions,
  setCachedPermissions,
} from "@/lib/cache/auth-cache";

/**
 * Available permission types
 */
export type Permission =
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

/**
 * Standard error response for authorization failures
 */
export interface AuthErrorResponse {
  success: false;
  error: {
    code: number;
    type: string;
    message: string;
    userMessage: string;
  };
}

/**
 * Check if user has a specific permission
 * Returns null if authorized, or a typed error response if not authorized
 */
export async function checkPermission(
  permission: Permission,
): Promise<NextResponse<AuthErrorResponse> | null> {
  let permissions: Set<Permission> | null;
  try {
    permissions = await getUserPermissions();
  } catch {
    console.error("Authorization check failed for session");
    return NextResponse.json<AuthErrorResponse>(
      {
        success: false,
        error: {
          code: 500,
          type: "INTERNAL_ERROR",
          message: "Authorization check failed",
          userMessage: "Could not check your permissions. Try again later.",
        },
      },
      { status: 500 },
    );
  }

  if (!permissions) {
    return NextResponse.json<AuthErrorResponse>(
      {
        success: false,
        error: {
          code: 401,
          type: "AUTH_REQUIRED",
          message: "Not authenticated",
          userMessage: "Sign in to continue.",
        },
      },
      { status: 401 },
    );
  }

  if (permissions.has(permission)) {
    return null;
  }

  return NextResponse.json<AuthErrorResponse>(
    {
      success: false,
      error: {
        code: 403,
        type: "PERMISSION_DENIED",
        message: `Permission denied: ${permission} required`,
        userMessage: "You do not have permission to perform this action.",
      },
    },
    { status: 403 },
  );
}

/**
 * Get all permissions of the current user.
 * Returns null if the user is not authenticated. Uses the permission cache.
 */
export async function getUserPermissions(): Promise<Set<Permission> | null> {
  const session = await getSession();
  if (!session.isLoggedIn || !session.user) return null;

  const config = await getSessionClickHouseConfig();
  if (!config) return null;

  const cached = await getCachedPermissions();
  if (cached.backend !== "fresh") {
    return cached.permissions as Set<Permission>;
  }

  const permissions = await computeAllPermissions(config, config.username);
  await setCachedPermissions(permissions);
  return permissions;
}

/**
 * Compute all permissions for a user (called when cache misses)
 */
async function computeAllPermissions(
  config: import("@/lib/clickhouse").ClickHouseConfig,
  username: string,
): Promise<Set<Permission>> {
  const permissions = new Set<Permission>();

  const effectiveRoles = await getEffectiveRoles(username);
  const globalAccess = await getGlobalAccess(username, effectiveRoles);
  // SELECT ON *.* gives data access only. Only ALL ON *.* gives admin access.
  const hasGlobalDataAccess = globalAccess.select || globalAccess.all;
  const hasGlobalAdminAccess = globalAccess.all;
  const client = createClient(config);

  const permissionChecks: Array<{ permission: Permission; check: () => Promise<boolean> }> = [
    { permission: "canManageUsers", check: async () => {
      if (effectiveRoles.has("clicklens_user_admin")) return true;
      if (hasGlobalAdminAccess) return true;
      try {
        await client.query("SHOW CREATE USER CURRENT_USER");
        return true;
      } catch { return false; }
    }},
    { permission: "canViewProcesses", check: async () => {
      if (effectiveRoles.has("clicklens_query_monitor")) return true;
      if (effectiveRoles.has("clicklens_cluster_monitor")) return true;
      return hasGlobalAdminAccess;
    }},
    { permission: "canKillQueries", check: async () => {
      if (effectiveRoles.has("clicklens_user_admin")) return true;
      if (effectiveRoles.has("clicklens_query_monitor")) return true;
      if (hasGlobalAdminAccess) return true;
      try {
        await client.query("SHOW CREATE USER CURRENT_USER");
        return true;
      } catch { return false; }
    }},
    { permission: "canViewCluster", check: async () => {
      if (effectiveRoles.has("clicklens_cluster_monitor")) return true;
      if (hasGlobalAdminAccess) return true;
      try {
        await client.query("SELECT 1 FROM system.metrics LIMIT 1");
        return true;
      } catch { return false; }
    }},
    { permission: "canBrowseTables", check: async () => {
      if (effectiveRoles.has("clicklens_table_explorer")) return true;
      if (hasGlobalDataAccess) return true;
      return await probeUserTableAccess(config);
    }},
    { permission: "canExecuteQueries", check: async () => {
      if (hasGlobalDataAccess) return true;
      if (await hasAccessibleDatabases(username)) return true;
      const probeResult = await probeUserDatabaseAccess(config);
      return probeResult.hasAccess;
    }},
    { permission: "canDiscover", check: async () => {
      if (hasGlobalDataAccess) return true;
      if (await hasAccessibleDatabases(username)) return true;
      const probeResult = await probeUserDatabaseAccess(config);
      return probeResult.hasAccess;
    }},
    { permission: "canViewSettings", check: async () => {
      if (effectiveRoles.has("clicklens_settings_admin")) return true;
      return hasGlobalAdminAccess;
    }},
    { permission: "canViewSystemLogs", check: async () => {
      if (effectiveRoles.has("clicklens_cluster_monitor")) return true;
      if (hasGlobalAdminAccess) return true;
      try {
        await client.query("SELECT 1 FROM system.text_log LIMIT 1");
        return true;
      } catch { return false; }
    }},
    { permission: "canViewServerLogs", check: async () => {
      if (effectiveRoles.has("clicklens_cluster_monitor")) return true;
      if (hasGlobalAdminAccess) return true;
      try {
        await client.query("SELECT 1 FROM system.text_log LIMIT 1");
        return true;
      } catch { return false; }
    }},
    { permission: "canViewCrashLogs", check: async () => {
      if (effectiveRoles.has("clicklens_cluster_monitor")) return true;
      if (hasGlobalAdminAccess) return true;
      try {
        await client.query("SELECT 1 FROM system.crash_log LIMIT 1");
        return true;
      } catch { return false; }
    }},
    { permission: "canViewSessionLogs", check: async () => {
      if (effectiveRoles.has("clicklens_cluster_monitor")) return true;
      if (hasGlobalAdminAccess) return true;
      try {
        await client.query("SELECT 1 FROM system.session_log LIMIT 1");
        return true;
      } catch { return false; }
    }},
  ];

  for (const { permission, check } of permissionChecks) {
    if (await check()) {
      permissions.add(permission);
    }
  }

  return permissions;
}

/**
 * Get all effective roles for a user (including inherited roles)
 */
async function getEffectiveRoles(
  username: string,
): Promise<Set<string>> {
  const effectiveRoles = new Set<string>();

  if (!isLensUserConfigured()) return effectiveRoles;
  const lensConfig = await getSessionLensConfig();
  if (!lensConfig) return effectiveRoles;

  try {
    const lensClient = createClient(lensConfig);

    // Get all role grants
    const allGrantsResult = await lensClient.query<{
      user_name: string | null;
      role_name: string | null;
      granted_role_name: string;
    }>(`
      SELECT user_name, role_name, granted_role_name
      FROM system.role_grants
    `);

    // Build maps for efficient lookup
    const userRoles = new Map<string, string[]>();
    const roleInheritance = new Map<string, string[]>();

    for (const grant of allGrantsResult.data) {
      if (grant.user_name) {
        if (!userRoles.has(grant.user_name)) {
          userRoles.set(grant.user_name, []);
        }
        userRoles.get(grant.user_name)!.push(grant.granted_role_name);
      } else if (grant.role_name) {
        if (!roleInheritance.has(grant.role_name)) {
          roleInheritance.set(grant.role_name, []);
        }
        roleInheritance.get(grant.role_name)!.push(grant.granted_role_name);
      }
    }

    // Recursively collect all roles
    function collectRoles(roleName: string) {
      if (effectiveRoles.has(roleName)) return;
      effectiveRoles.add(roleName);

      const children = roleInheritance.get(roleName) || [];
      for (const child of children) {
        collectRoles(child);
      }
    }

    // Start from user's direct roles
    const directRoles = userRoles.get(username) || [];
    for (const role of directRoles) {
      collectRoles(role);
    }
  } catch {
    // If we can't get roles, return empty set
  }

  return effectiveRoles;
}

/**
 * Get the user's global (*.*) grants, direct or through any effective role.
 * `select` is true for SELECT or ALL ON *.*, `all` is true only for ALL ON *.*.
 */
export async function getGlobalAccess(
  username: string,
  effectiveRoles?: Set<string>,
): Promise<{ select: boolean; all: boolean }> {
  const none = { select: false, all: false };
  if (!isLensUserConfigured()) {
    return none;
  }

  const lensConfig = await getSessionLensConfig();
  if (!lensConfig) {
    return none;
  }

  try {
    const client = createClient(lensConfig);
    const safeUser = escapeSqlString(username);
    const roles = effectiveRoles ?? (await getEffectiveRoles(username));

    const roleList = [...roles]
      .map((role) => `'${escapeSqlString(role)}'`)
      .join(",");

    const grantFilter = roleList
      ? `(user_name = '${safeUser}' OR role_name IN (${roleList}))`
      : `user_name = '${safeUser}'`;

    const globalCheck = await client.query(`
      SELECT countIf(access_type = 'ALL') as all_cnt, count() as select_cnt
      FROM system.grants
      WHERE ${grantFilter}
      AND (database IS NULL OR database = '*')
      AND access_type IN ('SELECT', 'ALL')
    `);

    const globalData = globalCheck.data as unknown as Array<{
      all_cnt: string | number;
      select_cnt: string | number;
    }>;
    const all = Number(globalData[0]?.all_cnt ?? 0) > 0;
    const select = Number(globalData[0]?.select_cnt ?? 0) > 0;
    if (all) return { select: true, all: true };

    // Fallback: SHOW GRANTS catches XML-configured users and GRANT ALL
    // that may not appear in system.grants
    const viaShowGrants = await getGlobalGrantsViaShowGrants(
      lensConfig,
      username,
    );
    return {
      select: select || viaShowGrants.select || viaShowGrants.all,
      all: viaShowGrants.all,
    };
  } catch {
    return none;
  }
}

/**
 * Check if user has access to any databases (for canExecuteQueries/canDiscover)
 */
async function hasAccessibleDatabases(username: string): Promise<boolean> {
  if (!isLensUserConfigured()) {
    return false;
  }

  const lensConfig = await getSessionLensConfig();
  if (!lensConfig) {
    return false;
  }

  try {
    const client = createClient(lensConfig);
    const safeUser = escapeSqlString(username);

    // Get user's roles
    const rolesResult = await client.query(`
      SELECT granted_role_name as role
      FROM system.role_grants
      WHERE user_name = '${safeUser}'
    `);
    const rolesData = rolesResult.data as unknown as Array<{ role: string }>;

    const userRoles = rolesData
      .map((r) => `'${escapeSqlString(r.role)}'`)
      .join(",");

    const grantFilter = userRoles
      ? `(user_name = '${safeUser}' OR role_name IN (${userRoles}))`
      : `user_name = '${safeUser}'`;

    // Check for any database access (direct grants or role grants)
    const dbCheckQuery = `
      SELECT count() as cnt FROM system.grants
      WHERE ${grantFilter}
      AND database IS NOT NULL
      AND database != '*'
      AND access_type IN ('SELECT', 'INSERT', 'ALTER', 'CREATE', 'DROP', 'ALL')
    `;

    const dbCheck = await client.query(dbCheckQuery);
    const dbData = dbCheck.data as unknown as Array<{ cnt: string | number }>;
    const cnt = dbData[0]?.cnt;
    return cnt !== 0 && cnt !== "0" && cnt !== undefined;
  } catch {
    return false;
  }
}
