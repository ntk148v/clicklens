/**
 * API route to check current user's permissions/capabilities
 * GET /api/auth/permissions
 *
 * Permission flags come from getUserPermissions, the same engine that
 * checkPermission uses. Uses LENS_USER (service account) to query
 * system.grants for the accessible databases list.
 */

import { NextResponse } from "next/server";
import {
  getGlobalAccess,
  getSessionClickHouseConfig,
  getSessionLensConfig,
  getUserPermissions,
} from "@/lib/auth";
import { createClient, isLensUserConfigured } from "@/lib/clickhouse";
import { escapeSqlString } from "@/lib/clickhouse/utils";
import { probeUserDatabaseAccess } from "@/lib/clickhouse/grants";

interface PermissionsResponse {
  success: boolean;
  permissions?: {
    canManageUsers: boolean;
    canViewProcesses: boolean;
    canKillQueries: boolean;
    canViewCluster: boolean;
    canBrowseTables: boolean;
    canExecuteQueries: boolean;
    canViewSettings: boolean;
    canViewSystemLogs: boolean;
    canViewServerLogs: boolean;
    canViewCrashLogs: boolean;
    canViewSessionLogs: boolean;
    canDiscover: boolean;
    accessibleDatabases: string[];
    username: string;
  };
  error?: string;
}

/**
 * Get the databases that the user can access.
 * Uses LENS_USER to query system.grants.
 */
async function getAccessibleDatabases(username: string): Promise<string[]> {
  // System/internal databases to exclude from user database lists
  const SYSTEM_DATABASES = [
    "system",
    "information_schema",
    "INFORMATION_SCHEMA",
  ];

  if (!isLensUserConfigured()) {
    // Fallback: can't determine, assume default access
    return ["default"];
  }

  const lensConfig = await getSessionLensConfig();
  if (!lensConfig) {
    return ["default"];
  }

  const client = createClient(lensConfig);
  const safeUser = escapeSqlString(username);

  try {
    // Get roles assigned to the user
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

    // SELECT or ALL ON *.* (direct or through roles) gives all databases
    const globalAccess = await getGlobalAccess(username);
    const hasGlobalAccess = globalAccess.select || globalAccess.all;

    let databases: string[] = [];

    if (hasGlobalAccess) {
      // User has global access, get all non-system databases
      const result = await client.query(
        `SELECT name FROM system.databases ORDER BY name`,
      );
      const allDbs = result.data as unknown as Array<{ name: string }>;
      databases = allDbs
        .map((db) => db.name)
        .filter((name) => !SYSTEM_DATABASES.includes(name));
    } else {
      // Get databases from direct grants and role grants
      const dbQuery = `
        SELECT DISTINCT database as name FROM system.grants
        WHERE ${grantFilter}
        AND database IS NOT NULL
        AND database != '*'
        AND access_type IN ('SELECT', 'INSERT', 'ALTER', 'CREATE', 'DROP', 'ALL')
      `;

      const result = await client.query(`
        SELECT DISTINCT name FROM (
          ${dbQuery}
          UNION ALL
          SELECT 'default' as name
        )
        WHERE name IN (SELECT name FROM system.databases)
        ORDER BY name
      `);

      const grantedDbs = result.data as unknown as Array<{ name: string }>;
      databases = grantedDbs
        .map((db) => db.name)
        .filter((name) => !SYSTEM_DATABASES.includes(name));
    }

    return databases;
  } catch (error) {
    console.error("Failed to get accessible databases:", error);
    // Fallback - safer than assuming access
    return [];
  }
}

export async function GET(): Promise<NextResponse<PermissionsResponse>> {
  try {
    const permissions = await getUserPermissions();
    const config = await getSessionClickHouseConfig();
    if (!permissions || !config) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 },
      );
    }

    const username = config.username;
    let accessibleDatabases = await getAccessibleDatabases(username);

    // FALLBACK: If system.grants has no databases (e.g., XML-configured user),
    // probe with the user's own credentials to list databases
    if (accessibleDatabases.length === 0) {
      const probeResult = await probeUserDatabaseAccess(config);
      accessibleDatabases = probeResult.databases;
    }

    return NextResponse.json({
      success: true,
      permissions: {
        canManageUsers: permissions.has("canManageUsers"),
        canViewProcesses: permissions.has("canViewProcesses"),
        canKillQueries: permissions.has("canKillQueries"),
        canViewCluster: permissions.has("canViewCluster"),
        canBrowseTables: permissions.has("canBrowseTables"),
        canExecuteQueries: permissions.has("canExecuteQueries"),
        canDiscover: permissions.has("canDiscover"),
        canViewSettings: permissions.has("canViewSettings"),
        canViewSystemLogs: permissions.has("canViewSystemLogs"),
        canViewServerLogs: permissions.has("canViewServerLogs"),
        canViewCrashLogs: permissions.has("canViewCrashLogs"),
        canViewSessionLogs: permissions.has("canViewSessionLogs"),
        accessibleDatabases,
        username,
      },
    });
  } catch (error) {
    console.error("Error checking permissions:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Failed to check permissions. Please try again.",
      },
      { status: 500 },
    );
  }
}
