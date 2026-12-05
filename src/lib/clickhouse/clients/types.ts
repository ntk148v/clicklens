/**
 * Common types for ClickHouse clients (HTTP and Native)
 */

export { isClickHouseError } from "../types";
export type { ClickHouseError } from "../types";
export type { ClickHouseConfig } from "../config";

/**
 * Common ClickHouse output formats
 */
export type ClickHouseFormat =
  | "JSON"
  | "JSONEachRow"
  | "JSONCompact"
  | "JSONCompactEachRow"
  | "JSONCompactEachRowWithNamesAndTypes"
  | "CSV"
  | "CSVWithNames"
  | "TabSeparated"
  | "TabSeparatedWithNames";

export interface ClickHouseStatistics {
  elapsed: number;
  rows_read: number;
  bytes_read: number;
  memory_usage?: number; // In bytes
}

export interface ClickHouseQueryResult<T = Record<string, unknown>> {
  data: T[];
  meta: Array<{ name: string; type: string }>;
  rows: number;
  rows_before_limit_at_least?: number;
  statistics: ClickHouseStatistics;
  query_id?: string;
}

export interface ClickHouseClient {
  /**
   * Execute a query and return results
   */
  query<T = Record<string, unknown>>(
    sql: string,
    options?: {
      timeout?: number;
      query_id?: string;
      query_params?: Record<string, string | number>;
      clickhouse_settings?: Record<string, unknown>;
    },
  ): Promise<ClickHouseQueryResult<T>>;

  /**
   * Execute a command (DDL, INSERT, etc.) without expecting results
   */
  command(sql: string): Promise<void>;

  /**
   * Test connection with a simple query
   */
  ping(): Promise<boolean>;

  /**
   * Get ClickHouse version
   */
  version(): Promise<string>;

  /**
   * Kill a running query by ID. Returns the number of matched queries.
   */
  killQuery(queryId: string): Promise<number>;

  /**
   * Execute a query and return a streamable result set
   */
  queryStream(
    sql: string,
    options?: {
      timeout?: number;
      query_id?: string;
      format?: ClickHouseFormat;
      clickhouse_settings?: Record<string, unknown>;
      abort_signal?: AbortSignal;
    },
  ): Promise<unknown>; // returning unknown to avoid deep type dependencies for now, or use complex type

  explain(sql: string): Promise<string[]>;
}
