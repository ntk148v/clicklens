/**
 * Cluster detection and management
 */
import { createClient } from "./client";
import { ClickHouseClient } from "./clients/types";
import { getClusterDefinition, getLensConfig } from "./config";

const clusterCache = new Map<string, { name: string | undefined; at: number }>();
const CLUSTER_CACHE_TTL_MS = 5 * 60 * 1000;

export async function getClusterName(
  client: ClickHouseClient,
  clusterId?: string,
): Promise<string | undefined> {
  // Per-cluster clickhouseCluster override (includes legacy CLICKHOUSE_CLUSTER
  // for the synthesized "default" cluster)
  if (clusterId) {
    const def = getClusterDefinition(clusterId);
    if (def?.clickhouseCluster) {
      return def.clickhouseCluster;
    }
  }

  // Global CLICKHOUSE_CLUSTER override: only for calls without a cluster ID
  if (!clusterId) {
    const configuredCluster = process.env.CLICKHOUSE_CLUSTER?.trim();
    if (configuredCluster) {
      return configuredCluster;
    }
  }

  const cacheKey = clusterId || "__legacy__";
  const cached = clusterCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CLUSTER_CACHE_TTL_MS) {
    return cached.name;
  }

  // Detect with the lens account: the caller may lack access to system.clusters
  const lensConfig = clusterId ? getLensConfig(clusterId) : null;
  const detectClient = lensConfig ? createClient(lensConfig) : client;

  try {
    const response = await detectClient.query<{ cluster: string }>(`
      SELECT cluster FROM system.clusters
      WHERE cluster NOT IN ('test')
        AND empty(database_replica_name)
      GROUP BY cluster
      ORDER BY cluster != 'default' DESC, cluster ASC
      LIMIT 1
    `);

    const name = response.data?.[0]?.cluster;
    clusterCache.set(cacheKey, { name, at: Date.now() });
    return name;
  } catch (error) {
    // Do not cache failures: retry on the next call
    console.warn("Failed to detect cluster name:", error);
    return undefined;
  }
}

/**
 * Reset the cluster name cache
 * Useful for testing or if cluster configuration changes
 */
export function resetClusterCache() {
  clusterCache.clear();
}
