import { beforeEach, afterEach, describe, expect, it, mock } from "bun:test";

import type { ClickHouseClient, ClickHouseQueryResult } from "./clients/types";

const LENS_HOST = "cluster-test-lens-host";
const lensQuery = mock();

// Copy the exports: Bun patches the module namespace in place when mocked.
const realClient = { ...(await import("@/lib/clickhouse/client")) };
let lensActive = false;

mock.module("@/lib/clickhouse/client", () => ({
  ...realClient,
  createClient: (config: Parameters<typeof realClient.createClient>[0]) =>
    lensActive && config.host === LENS_HOST
      ? ({ query: lensQuery } as unknown as ClickHouseClient)
      : realClient.createClient(config),
}));

const { getClusterName, resetClusterCache } = await import("./cluster");

function queryResult<T>(data: T[]): ClickHouseQueryResult<T> {
  return {
    data,
    meta: [],
    rows: data.length,
    statistics: {
      elapsed: 0,
      rows_read: data.length,
      bytes_read: 0,
    },
  };
}

function createClient(
  query: (sql: string) => ClickHouseQueryResult<{ cluster: string }>,
): ClickHouseClient {
  return {
    query: mock(async (sql: string) => query(sql)),
    command: mock(async () => {}),
    ping: mock(async () => true),
    version: mock(async () => "26.2.4.23"),
    killQuery: mock(async (): Promise<number> => 0),
    queryStream: mock(async () => ({})),
    explain: mock(async () => []),
  };
}

const ENV_KEYS = [
  "CLICKHOUSE_HOST",
  "LENS_USER",
  "CLICKHOUSE_CLUSTER",
  "CLICKHOUSE_CLUSTERS",
] as const;
const savedEnv: Record<string, string | undefined> = {};

describe("getClusterName", () => {
  beforeEach(() => {
    for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
    delete process.env.CLICKHOUSE_CLUSTER;
    delete process.env.CLICKHOUSE_CLUSTERS;
    delete process.env.CLICKHOUSE_HOST;
    delete process.env.LENS_USER;
    lensActive = true;
    lensQuery.mockReset();
    resetClusterCache();
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    lensActive = false;
    resetClusterCache();
  });

  it("filters out replicated database auto-clusters", async () => {
    const client = createClient((sql) => {
      if (sql.includes("empty(")) {
        return queryResult([{ cluster: "real_cluster" }]);
      }
      return queryResult([{ cluster: "ch_bronze_company" }]);
    });

    const clusterName = await getClusterName(client);
    const sql = String(
      (client.query as ReturnType<typeof mock>).mock.calls[0][0],
    );
    const normalizedSql = sql.replace(/\s+/g, " ");

    expect(clusterName).toBe("real_cluster");
    expect(client.query).toHaveBeenCalledTimes(1);
    expect(normalizedSql).toContain(
      "empty(database_replica_name)",
    );
  });

  it("keeps a real cluster when a replicated database has the same name", async () => {
    const client = createClient(() => queryResult([{ cluster: "default" }]));

    const clusterName = await getClusterName(client);
    const sql = String(
      (client.query as ReturnType<typeof mock>).mock.calls[0][0],
    );
    const normalizedSql = sql.replace(/\s+/g, " ");

    expect(clusterName).toBe("default");
    expect(normalizedSql).toContain(
      "empty(database_replica_name)",
    );
    expect(normalizedSql).not.toContain("system.databases");
  });

  it("falls back to local queries when no usable cluster is detected", async () => {
    const client = createClient(() => queryResult([]));

    await expect(getClusterName(client)).resolves.toBeUndefined();
  });

  it("uses CLICKHOUSE_CLUSTER when configured", async () => {
    process.env.CLICKHOUSE_CLUSTER = "default";
    const client = createClient(() => queryResult([{ cluster: "ignored" }]));

    await expect(getClusterName(client)).resolves.toBe("default");
    expect(client.query).not.toHaveBeenCalled();
  });

  it("ignores blank CLICKHOUSE_CLUSTER", async () => {
    process.env.CLICKHOUSE_CLUSTER = "   ";
    const client = createClient(() => queryResult([{ cluster: "ch_bronze_company" }]));

    const clusterName = await getClusterName(client);
    expect(clusterName).toBe("ch_bronze_company");
    expect(client.query).toHaveBeenCalledTimes(1);
  });

  it("caches detected names separately for alpha and beta", async () => {
    const alpha = createClient(() => queryResult([{ cluster: "alpha_ch" }]));
    const beta = createClient(() => queryResult([{ cluster: "beta_ch" }]));

    expect(await getClusterName(alpha, "alpha")).toBe("alpha_ch");
    expect(await getClusterName(beta, "beta")).toBe("beta_ch");
  });

  it("CLICKHOUSE_CLUSTER does not override unregistered cluster IDs", async () => {
    process.env.CLICKHOUSE_CLUSTER = "shared_override";
    const alpha = createClient(() => queryResult([{ cluster: "ignored" }]));
    const beta = createClient(() => queryResult([{ cluster: "beta_ch" }]));

    // Legacy call without clusterId uses the global override
    expect(await getClusterName(alpha)).toBe("shared_override");
    // Unregistered ID: no lens config, so the passed client detects
    expect(await getClusterName(beta, "beta")).toBe("beta_ch");
  });

  it("uses CLICKHOUSE_CLUSTER for the legacy default cluster", async () => {
    process.env.CLICKHOUSE_HOST = "h";
    process.env.LENS_USER = "u";
    process.env.CLICKHOUSE_CLUSTER = "prod";
    const client = createClient(() => queryResult([{ cluster: "other" }]));

    expect(await getClusterName(client, "default")).toBe("prod");
    expect(client.query).not.toHaveBeenCalled();
  });

  describe("with a registered cluster", () => {
    beforeEach(() => {
      process.env.CLICKHOUSE_CLUSTERS = JSON.stringify([
        { id: "c1", label: "C1", host: LENS_HOST, lensUser: "u", lensPassword: "p" },
      ]);
    });

    it("does not cache a failed detection", async () => {
      const userClient = createClient(() => queryResult([]));
      lensQuery
        .mockRejectedValueOnce(new Error("denied"))
        .mockResolvedValueOnce(queryResult([{ cluster: "c1" }]));
      expect(await getClusterName(userClient, "c1")).toBeUndefined();
      expect(await getClusterName(userClient, "c1")).toBe("c1");
    });

    it("detects with the lens client, not the caller client", async () => {
      const userClient = createClient(() => queryResult([{ cluster: "x" }]));
      lensQuery.mockResolvedValue(queryResult([{ cluster: "c1" }]));
      expect(await getClusterName(userClient, "c1")).toBe("c1");
      expect(userClient.query).not.toHaveBeenCalled();
    });

    it("caches an empty successful detection", async () => {
      const userClient = createClient(() => queryResult([]));
      lensQuery.mockResolvedValue(queryResult([]));
      expect(await getClusterName(userClient, "c1")).toBeUndefined();
      expect(await getClusterName(userClient, "c1")).toBeUndefined();
      expect(lensQuery).toHaveBeenCalledTimes(1);
    });
  });

  it("uses per-registry clickhouseCluster override when defined", async () => {
    process.env.CLICKHOUSE_CLUSTERS = JSON.stringify([
      { id: "alpha", label: "Alpha", host: "a", port: 8123, lensUser: "u", lensPassword: "p", clickhouseCluster: "alpha_ch" },
    ]);
    const client = createClient(() => queryResult([{ cluster: "ignored" }]));

    expect(await getClusterName(client, "alpha")).toBe("alpha_ch");
    expect(client.query).not.toHaveBeenCalled();
  });
});
