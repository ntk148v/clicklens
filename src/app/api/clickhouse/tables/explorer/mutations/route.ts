/**
 * API route for table explorer - mutation status
 * GET /api/clickhouse/tables/explorer/mutations?database=xxx&table=yyy
 */

import { NextRequest, NextResponse } from "next/server";
import { formatQueryError } from "@/lib/errors";
import { checkPermission, getSession, getSessionLensConfig } from "@/lib/auth";
import { createClient, isLensUserConfigured, isClickHouseError } from "@/lib/clickhouse";
import { getClusterName } from "@/lib/clickhouse/cluster";
import { escapeSqlString } from "@/lib/clickhouse/utils";
import { getTableMutationsQuery } from "@/lib/clickhouse/queries/tables";
import { getOrSet, tablesCache } from "@/lib/cache";

export interface MutationInfo {
  mutation_id: string;
  command: string;
  create_time: string;
  parts_to_do: number;
  is_done: number;
  latest_failed_part: string;
  latest_fail_time: string;
  latest_fail_reason: string;
  node?: string;
}

interface MutationsResponse {
  success: boolean;
  data?: {
    mutations: MutationInfo[];
    summary: {
      total: number;
      pending: number;
      completed: number;
      failed: number;
    };
  };
  error?: {
    code: number;
    message: string;
    type: string;
    userMessage: string;
  };
}

export async function GET(
  request: NextRequest,
): Promise<NextResponse<MutationsResponse | { success: false; error: string }>> {
  try {
    const session = await getSession();
    if (!session.isLoggedIn || !session.user) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 401,
            message: "Not authenticated",
            type: "AUTH_REQUIRED",
            userMessage: "Please log in first",
          },
        },
        { status: 401 },
      );
    }

    const permissionError = await checkPermission("canBrowseTables");
    if (permissionError) return permissionError;

    if (!isLensUserConfigured()) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 500,
            message: "Lens user not configured",
            type: "CONFIG_ERROR",
            userMessage: "Server not properly configured",
          },
        },
        { status: 500 },
      );
    }

    const { searchParams } = new URL(request.url);
    const database = searchParams.get("database");
    const table = searchParams.get("table");

    if (!database || !table) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 400,
            message: "Database and table parameters are required",
            type: "BAD_REQUEST",
            userMessage: "Please specify database and table",
          },
        },
        { status: 400 },
      );
    }

    const lensConfig = await getSessionLensConfig();
    if (!lensConfig) {
      return NextResponse.json(
        {
          success: false,
          error: formatQueryError("Lens config not available", 500),
        },
        { status: 500 },
      );
    }

    const client = createClient(lensConfig);
    const safeDatabase = escapeSqlString(database);
    const safeTable = escapeSqlString(table);

    // Auto-detect cluster
    const clusterName = await getClusterName(client, lensConfig.clusterId);

    // Cache key includes database and table for proper isolation
    const cacheScope = lensConfig.clusterId ?? "legacy";
    const cacheKey = `tables:mutations:${cacheScope}:${database}:${table}`;

    const data = await getOrSet(
      tablesCache,
      cacheKey,
      async () => {
        const result = await client.query<MutationInfo>(
          getTableMutationsQuery(safeDatabase, safeTable, clusterName),
        );

        const mutations = result.data as unknown as MutationInfo[];

        // Compute summary
        const summary = {
          total: mutations.length,
          pending: mutations.filter((m) => m.is_done === 0 && !m.latest_fail_reason)
            .length,
          completed: mutations.filter((m) => m.is_done === 1).length,
          failed: mutations.filter((m) => m.latest_fail_reason).length,
        };

        return { mutations, summary };
      },
    );

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("Table mutations error:", error);

    return NextResponse.json(
      {
        success: false,
        error: formatQueryError(
          error instanceof Error ? error : String(error),
          isClickHouseError(error) ? error.code : undefined,
          true,
        ),
      },
      { status: 500 },
    );
  }
}
