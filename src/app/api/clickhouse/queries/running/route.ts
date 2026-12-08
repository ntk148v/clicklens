/**
 * API route for running queries
 * GET /api/clickhouse/queries/running
 */

import { NextResponse } from "next/server";
import { checkPermission, getSession, getSessionLensConfig } from "@/lib/auth";
import { createClient, isLensUserConfigured, isClickHouseError } from "@/lib/clickhouse";
import { getClusterName } from "@/lib/clickhouse/cluster";
import { getRunningQueriesQuery } from "@/lib/clickhouse/monitoring/queries";

export interface RunningQuery {
  query_id: string;
  user: string;
  query: string;
  elapsed: number;
  read_rows: number;
  read_bytes: number;
  memory_usage: number;
  is_initial_query: number;
  current_database: string;
  client_name: string;
}

interface RunningQueriesResponse {
  success: boolean;
  data?: RunningQuery[];
  error?: {
    code: number;
    message: string;
    type: string;
    userMessage: string;
  };
}

export async function GET(): Promise<NextResponse<RunningQueriesResponse | { success: false; error: string }>> {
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
        { status: 401 }
      );
    }

    const permissionError = await checkPermission("canViewProcesses");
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
        { status: 500 }
      );
    }

    const lensConfig = await getSessionLensConfig();
    if (!lensConfig) {
      return NextResponse.json({
        success: false,
        error: {
          code: 500,
          message: "Lens config not available",
          type: "CONFIG_ERROR",
          userMessage: "Server not properly configured",
        },
      });
    }

    const client = createClient(lensConfig);
    const clusterName = await getClusterName(client, lensConfig.clusterId);

    const result = await client.query<RunningQuery>(
      getRunningQueriesQuery(clusterName)
    );

    return NextResponse.json({
      success: true,
      data: result.data as unknown as RunningQuery[],
    });
  } catch (error) {
    console.error("Running queries error:", error);

    if (isClickHouseError(error)) {
      return NextResponse.json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
          type: error.type,
          userMessage: error.userMessage || error.message,
        },
      });
    }

    return NextResponse.json({
      success: false,
      error: {
        code: 500,
        message: error instanceof Error ? error.message : "Unknown error",
        type: "INTERNAL_ERROR",
        userMessage: "Failed to fetch running queries",
      },
    });
  }
}
