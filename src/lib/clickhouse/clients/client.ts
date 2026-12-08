import https from "https";
import {
  createClient,
  type ClickHouseClient as OfficialClickHouseClient,
  type ClickHouseSettings,
} from "@clickhouse/client";
import { type ClickHouseConfig, buildConnectionUrl } from "../config";
import {
  type ClickHouseClient,
  type ClickHouseFormat,
  type ClickHouseQueryResult,
} from "./types";
import { escapeSqlString } from "../utils";

/**
 * ClickHouse Client Implementation
 * Uses @clickhouse/client (HTTP interface) for communication
 */
export class ClickHouseClientImpl implements ClickHouseClient {
  private client: OfficialClickHouseClient;
  private settings?: Record<string, unknown>;

  constructor(
    config: ClickHouseConfig,
    options?: { requestTimeoutMs?: number },
  ) {
    this.settings = config.settings;
    this.client = createClient({
      url: buildConnectionUrl(config),
      username: config.username,
      password: config.password,
      database: config.database,
      request_timeout: options?.requestTimeoutMs ?? 300_000, // Default 300s
      application: "ClickLens",
      ...(config.secure && !config.verifySsl
        ? {
            http_agent: new https.Agent({
              rejectUnauthorized: false,
              keepAlive: true,
            }),
          }
        : {}),
    });
  }

  async close(): Promise<void> {
    await this.client.close();
  }

  async query<T = Record<string, unknown>>(
    sql: string,
    options?: {
      timeout?: number;
      query_id?: string;
      query_params?: Record<string, string | number>;
      clickhouse_settings?: Record<string, unknown>;
    },
  ): Promise<ClickHouseQueryResult<T>> {
    const resultSet = await this.client.query({
      query: sql,
      format: "JSON",
      query_id: options?.query_id,
      query_params: options?.query_params,
      clickhouse_settings: {
        date_time_output_format: "iso",
        ...(this.settings || {}),
        ...(options?.clickhouse_settings || {}),
        ...(options?.timeout
          ? { max_execution_time: Math.ceil(options.timeout / 1000) }
          : undefined),
      },
    });

    const result = await resultSet.json<{
      data: T[];
      meta: Array<{ name: string; type: string }>;
      rows: number;
      statistics: {
        elapsed: number;
        rows_read: number;
        bytes_read: number;
      };
    }>();

    return {
      data: (result.data as T[]) || [],
      meta: result.meta || [],
      rows: result.rows || 0,
      statistics: {
        elapsed: result.statistics?.elapsed || 0,
        rows_read: result.statistics?.rows_read || 0,
        bytes_read: result.statistics?.bytes_read || 0,
      },
      query_id: resultSet.query_id,
    };
  }

  async command(sql: string): Promise<void> {
    await this.client.command({
      query: sql,
    });
  }

  async ping(): Promise<boolean> {
    try {
      await this.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }

  async version(): Promise<string> {
    const result = await this.query<{ version: string }>(
      "SELECT version() AS version",
    );
    return result.data[0].version;
  }

  async killQuery(queryId: string): Promise<number> {
    const escapedQueryId = escapeSqlString(queryId);
    const result = await this.query<{ query_id?: string }>(
      `KILL QUERY WHERE query_id = '${escapedQueryId}' SYNC`,
    );
    return result.data.length;
  }

  async explain(sql: string): Promise<string[]> {
    // Only allow EXPLAIN on read-only statements to prevent injection
    const stripped = sql.replace(/(?:\/\*[\s\S]*?\*\/|--[^\n]*\n?|\s+)/g, " ").trim();
    const firstWord = stripped.split(/\s/)[0]?.toUpperCase();
    if (!["SELECT", "WITH", "SHOW", "DESCRIBE", "DESC"].includes(firstWord || "")) {
      throw new Error(`EXPLAIN is only supported for read-only statements, got: ${firstWord}`);
    }
    const result = await this.query<{ explain: string }>(`EXPLAIN ${sql}`);
    return result.data.map((row) => row.explain);
  }
  async queryStream(
    sql: string,
    options?: {
      timeout?: number;
      query_id?: string;
      format?: ClickHouseFormat;
      clickhouse_settings?: ClickHouseSettings;
      abort_signal?: AbortSignal;
    },
  ): Promise<unknown> {
    const settings: ClickHouseSettings = {
      ...(this.settings as ClickHouseSettings),
      ...options?.clickhouse_settings,
    };

    if (options?.timeout) {
      settings.max_execution_time = Math.ceil(options.timeout / 1000);
    }

    return this.client.query({
      query: sql,
      format: options?.format ?? "JSON",
      query_id: options?.query_id,
      clickhouse_settings: settings,
      abort_signal: options?.abort_signal,
    });
  }
}
