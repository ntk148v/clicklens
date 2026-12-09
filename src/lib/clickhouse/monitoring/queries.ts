/**
 * ClickHouse Monitoring SQL Queries
 * Pre-built queries for fetching monitoring data from system tables
 *
 * TIMEZONE CONVENTION:
 * All datetime columns (event_time, event_time_microseconds, etc.) are stored in UTC.
 * Timezone conversion to user's local time is handled client-side via formatDateTime()
 * in src/lib/utils.ts. When filtering by time, use UTC timestamps or parseDateTimeBestEffort()
 * which handles ISO 8601 strings with timezone info.
 *
 * Cluster-aware queries use clusterAllReplicas() to aggregate data from all nodes.
 * Single-node queries are also available as fallback.
 */

// =============================================================================
// Cluster Detection
// =============================================================================

// Get available clusters
export const CLUSTERS_LIST_QUERY = `
SELECT DISTINCT cluster FROM system.clusters ORDER BY cluster
`;

// =============================================================================
// Overview Queries - Categorized metrics (single node)
// =============================================================================

// Server category: basic server info
export const SERVER_INFO_QUERY = `
SELECT
  (SELECT value FROM system.asynchronous_metrics WHERE metric = 'Uptime') AS uptime,
  (SELECT version()) AS version,
  (SELECT value FROM system.metrics WHERE metric = 'TCPConnection') AS tcp_connections,
  (SELECT value FROM system.metrics WHERE metric = 'HTTPConnection') AS http_connections,
  (SELECT hostName()) AS hostname
`;

// Query category: query-related metrics
export const QUERY_METRICS_QUERY = `
SELECT
  (SELECT value FROM system.metrics WHERE metric = 'Query') AS running_queries,
  (SELECT value FROM system.metrics WHERE metric = 'QueryThread') AS query_threads,
  (SELECT value FROM system.metrics WHERE metric = 'QueryPreempted') AS preempted_queries,
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event IN ('Query', 'SelectQuery', 'InsertQuery')) AS total_queries,
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event = 'FailedQuery') AS failed_queries,
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event = 'SelectQuery') AS select_queries,
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event = 'InsertQuery') AS insert_queries
`;

// Memory category: memory-related metrics
export const MEMORY_METRICS_QUERY = `
SELECT
  (SELECT value FROM system.metrics WHERE metric = 'MemoryTracking') AS memory_used,
  (SELECT value FROM system.asynchronous_metrics WHERE metric = 'OSMemoryTotal') AS memory_total,
  (SELECT value FROM system.metrics WHERE metric = 'MergesMutationsMemoryTracking') AS merge_memory,
  (SELECT value FROM system.asynchronous_metrics WHERE metric = 'MemoryResident') AS memory_resident,
  (SELECT value FROM system.asynchronous_metrics WHERE metric = 'MemoryShared') AS memory_shared
`;

// Merge & Parts category
export const MERGE_METRICS_QUERY = `
SELECT
  (SELECT value FROM system.metrics WHERE metric = 'Merge') AS running_merges,
  (SELECT value FROM system.metrics WHERE metric = 'PartMutation') AS running_mutations,
  (SELECT value FROM system.metrics WHERE metric = 'BackgroundMergesAndMutationsPoolTask') AS background_pool_tasks,
  (SELECT value FROM system.asynchronous_metrics WHERE metric = 'MaxPartCountForPartition') AS max_parts_per_partition,
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event = 'MergedRows') AS merged_rows,
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event = 'MergedUncompressedBytes') AS merged_bytes
`;

// Throughput category: rows/bytes per second
export const THROUGHPUT_METRICS_QUERY = `
SELECT
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event = 'InsertedRows') AS inserted_rows,
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event = 'InsertedBytes') AS inserted_bytes,
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event = 'SelectedRows') AS selected_rows,
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event = 'SelectedBytes') AS selected_bytes
`;

// CPU & IO category
export const CPU_IO_METRICS_QUERY = `
SELECT
  (SELECT value FROM system.asynchronous_metrics WHERE metric = 'OSUserTimeCPU') AS cpu_user,
  (SELECT value FROM system.asynchronous_metrics WHERE metric = 'OSSystemTimeCPU') AS cpu_system,
  (SELECT value FROM system.asynchronous_metrics WHERE metric = 'OSIOWaitTimeCPU') AS io_wait,
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event = 'ReadBufferFromFileDescriptorReadBytes') AS disk_read_bytes,
  (SELECT coalesce(sum(value), 0) FROM system.events WHERE event = 'WriteBufferFromFileDescriptorWriteBytes') AS disk_write_bytes
`;

// Combined overview query for dashboard
export const OVERVIEW_QUERY = `
SELECT
  (SELECT value FROM system.asynchronous_metrics WHERE metric = 'Uptime') AS uptime,
  (SELECT version()) AS version,
  (SELECT value FROM system.metrics WHERE metric = 'Query') AS active_queries,
  (SELECT value FROM system.metrics WHERE metric = 'TCPConnection') AS tcp_connections,
  (SELECT value FROM system.metrics WHERE metric = 'HTTPConnection') AS http_connections,
  (SELECT value FROM system.metrics WHERE metric = 'MemoryTracking') AS memory_used,
  (SELECT value FROM system.asynchronous_metrics WHERE metric = 'OSMemoryTotal') AS memory_total,
  (SELECT value FROM system.metrics WHERE metric = 'ReadonlyReplica') AS readonly_replicas,
  (SELECT value FROM system.asynchronous_metrics WHERE metric = 'MaxPartCountForPartition') AS max_parts_per_partition,
  (SELECT value FROM system.metrics WHERE metric = 'BackgroundMergesAndMutationsPoolTask') AS background_pool_tasks
`;

// =============================================================================
// Cluster-Aware Overview Queries
// =============================================================================

// Note: Cluster-wide metrics are aggregated via time-series queries.
// For real-time metrics, we query the local node only.

// =============================================================================
// Time Series Queries for Charts (Cluster-Aware)
// =============================================================================

// Query throughput over time - cluster-aware
export const getQueriesPerMinuteQuery = (
  intervalMinutes: number = 60,
  clusterName?: string,
) => {
  if (clusterName) {
    return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  count() AS value
FROM clusterAllReplicas('${clusterName}', system.query_log)
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp
ORDER BY timestamp
SETTINGS skip_unavailable_shards = 1
`;
  }
  return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  count() AS value
FROM system.query_log
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp
ORDER BY timestamp
`;
};

// Inserted rows per minute - cluster-aware
export const getInsertedRowsPerMinuteQuery = (
  intervalMinutes: number = 60,
  clusterName?: string,
) => {
  if (clusterName) {
    return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  sum(written_rows) AS value
FROM clusterAllReplicas('${clusterName}', system.query_log)
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp
ORDER BY timestamp
SETTINGS skip_unavailable_shards = 1
`;
  }
  return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  sum(written_rows) AS value
FROM system.query_log
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp
ORDER BY timestamp
`;
};

// Selected bytes per minute - cluster-aware
export const getSelectedBytesPerMinuteQuery = (
  intervalMinutes: number = 60,
  clusterName?: string,
) => {
  if (clusterName) {
    return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  sum(read_bytes) AS value
FROM clusterAllReplicas('${clusterName}', system.query_log)
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp
ORDER BY timestamp
SETTINGS skip_unavailable_shards = 1
`;
  }
  return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  sum(read_bytes) AS value
FROM system.query_log
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp
ORDER BY timestamp
`;
};

// Memory usage over time - cluster-aware
export const getMemoryUsageHistoryQuery = (
  intervalMinutes: number = 60,
  clusterName?: string,
) => {
  if (clusterName) {
    return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  sum(memory_usage) AS value
FROM clusterAllReplicas('${clusterName}', system.query_log)
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp
ORDER BY timestamp
SETTINGS skip_unavailable_shards = 1
`;
  }
  return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  max(memory_usage) AS value
FROM system.query_log
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp
ORDER BY timestamp
`;
};

// =============================================================================
// Per-Node Time Series Queries (for multi-line charts)
// =============================================================================

// Per-node queries per minute
export const getPerNodeQueriesQuery = (
  intervalMinutes: number = 60,
  clusterName?: string,
) => {
  if (clusterName) {
    return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  hostname() AS node,
  count() AS value
FROM clusterAllReplicas('${clusterName}', system.query_log)
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp, node
ORDER BY timestamp, node
SETTINGS skip_unavailable_shards = 1
`;
  }
  return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  hostName() AS node,
  count() AS value
FROM system.query_log
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp, node
ORDER BY timestamp, node
`;
};

// Per-node memory usage
export const getPerNodeMemoryQuery = (
  intervalMinutes: number = 60,
  clusterName?: string,
) => {
  if (clusterName) {
    return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  hostname() AS node,
  max(memory_usage) AS value
FROM clusterAllReplicas('${clusterName}', system.query_log)
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp, node
ORDER BY timestamp, node
SETTINGS skip_unavailable_shards = 1
`;
  }
  return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  hostName() AS node,
  max(memory_usage) AS value
FROM system.query_log
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp, node
ORDER BY timestamp, node
`;
};

// Per-node inserted rows
export const getPerNodeInsertedRowsQuery = (
  intervalMinutes: number = 60,
  clusterName?: string,
) => {
  if (clusterName) {
    return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  hostname() AS node,
  sum(written_rows) AS value
FROM clusterAllReplicas('${clusterName}', system.query_log)
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp, node
ORDER BY timestamp, node
SETTINGS skip_unavailable_shards = 1
`;
  }
  return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  hostName() AS node,
  sum(written_rows) AS value
FROM system.query_log
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp, node
ORDER BY timestamp, node
`;
};

// Per-node selected bytes
export const getPerNodeSelectedBytesQuery = (
  intervalMinutes: number = 60,
  clusterName?: string,
) => {
  if (clusterName) {
    return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  hostname() AS node,
  sum(read_bytes) AS value
FROM clusterAllReplicas('${clusterName}', system.query_log)
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp, node
ORDER BY timestamp, node
SETTINGS skip_unavailable_shards = 1
`;
  }
  return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  hostName() AS node,
  sum(read_bytes) AS value
FROM system.query_log
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp, node
ORDER BY timestamp, node
`;
};

// Query duration percentiles over time - cluster-aware
export const getQueryDurationHistoryQuery = (
  intervalMinutes: number = 60,
  clusterName?: string,
) => {
  if (clusterName) {
    return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  avg(query_duration_ms) AS avg_duration,
  quantile(0.95)(query_duration_ms) AS p95_duration,
  quantile(0.99)(query_duration_ms) AS p99_duration
FROM clusterAllReplicas('${clusterName}', system.query_log)
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp
ORDER BY timestamp
SETTINGS skip_unavailable_shards = 1
`;
  }
  return `
SELECT
  toStartOfMinute(event_time) AS timestamp,
  avg(query_duration_ms) AS avg_duration,
  quantile(0.95)(query_duration_ms) AS p95_duration,
  quantile(0.99)(query_duration_ms) AS p99_duration
FROM system.query_log
WHERE
  event_time > now() - INTERVAL ${intervalMinutes} MINUTE
  AND type = 'QueryFinish'
GROUP BY timestamp
ORDER BY timestamp
`;
};

// =============================================================================
// Metrics Queries
// =============================================================================

export const METRICS_QUERY = `
SELECT
  metric,
  value,
  description,
  multiIf(
    metric LIKE '%Query%' OR metric LIKE '%Select%', 'query',
    metric LIKE '%Connection%' OR metric LIKE '%TCP%' OR metric LIKE '%HTTP%', 'connection',
    metric LIKE '%Memory%', 'memory',
    metric LIKE '%Merge%', 'merge',
    metric LIKE '%Replica%' OR metric LIKE '%ZooKeeper%' OR metric LIKE '%Keeper%', 'replication',
    metric LIKE '%Insert%' OR metric LIKE '%Write%', 'insert',
    metric LIKE '%Read%' OR metric LIKE '%IO%' OR metric LIKE '%Disk%', 'io',
    'other'
  ) AS category
FROM system.metrics
ORDER BY category, metric
`;

export const ASYNC_METRICS_QUERY = `
SELECT metric, value, description
FROM system.asynchronous_metrics
ORDER BY metric
`;

export const EVENTS_QUERY = `
SELECT event, value, description
FROM system.events
ORDER BY event
`;

// Filter metrics by category
export const getMetricsByCategoryQuery = (category: string) => `
SELECT metric, value, description, '${category}' AS category
FROM system.metrics
WHERE
  ${
    category === "query"
      ? "metric LIKE '%Query%' OR metric LIKE '%Select%'"
      : category === "connection"
        ? "metric LIKE '%Connection%' OR metric LIKE '%TCP%' OR metric LIKE '%HTTP%'"
        : category === "memory"
          ? "metric LIKE '%Memory%'"
          : category === "merge"
            ? "metric LIKE '%Merge%'"
            : category === "replication"
              ? "metric LIKE '%Replica%' OR metric LIKE '%ZooKeeper%' OR metric LIKE '%Keeper%'"
              : category === "insert"
                ? "metric LIKE '%Insert%' OR metric LIKE '%Write%'"
                : category === "io"
                  ? "metric LIKE '%Read%' OR metric LIKE '%IO%' OR metric LIKE '%Disk%'"
                  : "1=1"
  }
ORDER BY metric
`;

// =============================================================================
// Replication Queries
// =============================================================================

export const getReplicasQuery = (clusterName?: string) => {
  const table = clusterName
    ? `clusterAllReplicas('${clusterName}', system.replicas)`
    : "system.replicas";
  return `
SELECT
  database,
  table,
  engine,
  is_leader AS isLeader,
  can_become_leader AS canBecomeLeader,
  is_readonly AS isReadonly,
  is_session_expired AS isSessionExpired,
  future_parts AS futurePartsCount,
  parts_to_check AS partsToCheckCount,
  zookeeper_path AS zookeeperPath,
  replica_name AS replicaName,
  replica_path AS replicaPath,
  columns_version AS columnsVersion,
  queue_size AS queueSize,
  inserts_in_queue AS insertsInQueue,
  merges_in_queue AS mergesInQueue,
  part_mutations_in_queue AS partMutationsInQueue,
  queue_oldest_time AS queueOldestTime,
  inserts_oldest_time AS insertsOldestTime,
  merges_oldest_time AS mergesOldestTime,
  log_max_index AS logMaxIndex,
  log_pointer AS logPointer,
  last_queue_update AS lastQueueUpdate,
  absolute_delay AS absoluteDelay,
  total_replicas AS totalReplicas,
  active_replicas AS activeReplicas
FROM ${table}
ORDER BY database, table
`;
};

// @deprecated Use getReplicasQuery instead
export const REPLICAS_QUERY = getReplicasQuery();

export const getReplicaSummaryQuery = (clusterName?: string) => {
  const table = clusterName
    ? `clusterAllReplicas('${clusterName}', system.replicas)`
    : "system.replicas";
  return `
SELECT
  count() AS totalTables,
  countIf(is_leader) AS leaderCount,
  countIf(is_readonly) AS readonlyCount,
  countIf(absolute_delay > 0) AS delayedCount,
  max(absolute_delay) AS maxDelay,
  sum(queue_size) AS totalQueueSize
FROM ${table}
`;
};

// @deprecated Use getReplicaSummaryQuery instead
export const REPLICA_SUMMARY_QUERY = getReplicaSummaryQuery();

// =============================================================================
// Running Queries & Operations
// =============================================================================

export const getRunningQueriesQuery = (clusterName?: string, preview = false) => {
  const table = clusterName
    ? `clusterAllReplicas('${clusterName}', system.processes)`
    : "system.processes";
  return `
SELECT
  query_id,
  user,
  query,
  elapsed,
  read_rows,
  read_bytes,
  written_rows,
  written_bytes,
  memory_usage,
  peak_memory_usage,
  query_kind,
  is_initial_query,
  client_name,
  formatReadableTimeDelta(elapsed) AS elapsed_readable,
  formatReadableSize(memory_usage) AS memory_readable,
  formatReadableSize(read_bytes) AS read_bytes_readable,
  formatReadableQuantity(read_rows) AS read_rows_readable
FROM ${table}
WHERE is_cancelled = 0
ORDER BY elapsed DESC
${preview ? "LIMIT 5" : ""}
`;
};

// @deprecated Use getRunningQueriesQuery instead
export const RUNNING_QUERIES_QUERY = getRunningQueriesQuery();

export const getMergesQuery = (clusterName?: string) => {
  const table = clusterName
    ? `clusterAllReplicas('${clusterName}', system.merges)`
    : "system.merges";
  return `
SELECT
  database,
  table,
  elapsed,
  progress,
  num_parts,
  source_part_names,
  result_part_name,
  total_size_bytes_compressed,
  bytes_read_uncompressed,
  bytes_written_uncompressed,
  rows_read,
  rows_written,
  memory_usage,
  merge_type,
  formatReadableSize(total_size_bytes_compressed) AS size_readable,
  formatReadableTimeDelta(elapsed) AS elapsed_readable
FROM ${table}
ORDER BY elapsed DESC
`;
};

// @deprecated Use getMergesQuery instead
export const MERGES_QUERY = getMergesQuery();

export const getMutationsQuery = (clusterName?: string) => {
  const table = clusterName
    ? `clusterAllReplicas('${clusterName}', system.mutations)`
    : "system.mutations";
  return `
SELECT
  database,
  table,
  mutation_id AS mutationId,
  command,
  create_time AS createTime,
  is_done AS isDone,
  latest_failed_part AS latestFailedPart,
  latest_fail_time AS latestFailTime,
  latest_fail_reason AS latestFailReason,
  parts_to_do AS partsToDo,
  formatReadableTimeDelta(dateDiff('second', create_time, now())) AS elapsed_readable
FROM ${table}
WHERE NOT is_done
ORDER BY create_time DESC
`;
};

// @deprecated Use getMutationsQuery instead
export const MUTATIONS_QUERY = getMutationsQuery();

// Merge summary for operations dashboard
export const MERGE_SUMMARY_QUERY = `
SELECT
  count() AS activeMerges,
  coalesce(sum(total_size_bytes_compressed), 0) AS totalBytesProcessing,
  coalesce(avg(progress), 0) AS avgProgress
FROM system.merges
`;

// Mutation summary for operations dashboard
export const MUTATION_SUMMARY_QUERY = `
SELECT
  count() AS activeMutations,
  countIf(latest_fail_reason != '') AS failedMutations,
  sum(length(parts_to_do_names)) AS totalPartsToDo
FROM system.mutations
WHERE NOT is_done
`;

// =============================================================================
// Health Check Queries
// =============================================================================

export const HEALTH_CHECKS_QUERY = `
SELECT 'Uptime' AS name,
       'Server uptime in seconds' AS description,
       toString(toUInt64(value)) AS value,
       'seconds' AS unit
FROM system.asynchronous_metrics
WHERE metric = 'Uptime'

UNION ALL

SELECT 'Active Queries' AS name,
       'Currently running queries' AS description,
       toString(value) AS value,
       '' AS unit
FROM system.metrics
WHERE metric = 'Query'

UNION ALL

SELECT 'Memory Usage' AS name,
       'Current tracked memory usage' AS description,
       formatReadableSize(value) AS value,
       '' AS unit
FROM system.metrics
WHERE metric = 'MemoryTracking'

UNION ALL

SELECT 'Readonly Replicas' AS name,
       'Number of readonly replicas' AS description,
       toString(value) AS value,
       '' AS unit
FROM system.metrics
WHERE metric = 'ReadonlyReplica'

UNION ALL

SELECT 'Parts to Check' AS name,
       'Number of parts requiring validation' AS description,
       toString(coalesce(sum(parts_to_check), 0)) AS value,
       '' AS unit
FROM system.replicas

UNION ALL

SELECT 'Replication Delay' AS name,
       'Maximum replication delay' AS description,
       toString(coalesce(max(absolute_delay), 0)) AS value,
       'seconds' AS unit
FROM system.replicas

UNION ALL

SELECT 'Max Parts Per Partition' AS name,
       'Maximum parts count in any partition' AS description,
       toString(toUInt64(value)) AS value,
       '' AS unit
FROM system.asynchronous_metrics
WHERE metric = 'MaxPartCountForPartition'
`;

// =============================================================================
// Disk & Storage Queries
// =============================================================================

// Single node disks query
export const DISKS_QUERY = `
SELECT
  hostName() AS node,
  name,
  path,
  free_space AS freeSpace,
  total_space AS totalSpace,
  (total_space - free_space) AS usedSpace,
  round((total_space - free_space) * 100 / nullIf(total_space, 0), 2) AS usedPercentage,
  unreserved_space AS unreservedSpace,
  type
FROM system.disks
ORDER BY node, name
`;

// Cluster-aware disks query
export const getDashboardDisksQuery = (clusterName?: string) => {
  if (clusterName) {
    return `
SELECT
  hostname() AS node,
  name,
  path,
  free_space AS freeSpace,
  total_space AS totalSpace,
  (total_space - free_space) AS usedSpace,
  round((total_space - free_space) * 100 / nullIf(total_space, 0), 2) AS usedPercentage,
  unreserved_space AS unreservedSpace,
  type
FROM clusterAllReplicas('${clusterName}', system.disks)
ORDER BY node, name
SETTINGS skip_unavailable_shards = 1
`;
  }
  return DISKS_QUERY;
};

// Parts summary by disk (for compression info) - cluster aware
export const getDisksWithPartsQuery = (clusterName?: string) => {
  const singleNode = `
SELECT
  hostName() AS node,
  disk_name AS diskName,
  count() AS partsCount,
  sum(rows) AS totalRows,
  sum(bytes_on_disk) AS bytesOnDisk,
  sum(data_compressed_bytes) AS compressedBytes,
  sum(data_uncompressed_bytes) AS uncompressedBytes,
  round(sum(data_compressed_bytes) / nullIf(sum(data_uncompressed_bytes), 0), 4) AS compressionRatio
FROM system.parts
WHERE active = 1
GROUP BY node, diskName
ORDER BY node, diskName
`;
  if (clusterName) {
    return `
SELECT
  hostname() AS node,
  disk_name AS diskName,
  count() AS partsCount,
  sum(rows) AS totalRows,
  sum(bytes_on_disk) AS bytesOnDisk,
  sum(data_compressed_bytes) AS compressedBytes,
  sum(data_uncompressed_bytes) AS uncompressedBytes,
  round(sum(data_compressed_bytes) / nullIf(sum(data_uncompressed_bytes), 0), 4) AS compressionRatio
FROM clusterAllReplicas('${clusterName}', system.parts)
WHERE active = 1
GROUP BY node, diskName
ORDER BY node, diskName
SETTINGS skip_unavailable_shards = 1
`;
  }
  return singleNode;
};

// Disk summary for storage overview
export const DISK_SUMMARY_QUERY = `
SELECT
  count() AS totalDisks,
  sum(total_space) AS totalSpace,
  sum(total_space - free_space) AS usedSpace,
  sum(free_space) AS freeSpace,
  round(sum(total_space - free_space) * 100 / nullIf(sum(total_space), 0), 2) AS usedPercentage
FROM system.disks
`;

export const PARTS_BY_TABLE_QUERY = `
SELECT
  database,
  table,
  count() AS parts_count,
  sum(rows) AS total_rows,
  sum(bytes_on_disk) AS total_bytes,
  min(min_date) AS min_date,
  max(max_date) AS max_date
FROM system.parts
WHERE active
GROUP BY database, table
ORDER BY total_bytes DESC
LIMIT 100
`;

// =============================================================================
// ZooKeeper/Keeper Queries
// =============================================================================

// Get basic ZooKeeper metrics
export const KEEPER_METRICS_QUERY = `
SELECT
  (SELECT coalesce(value, 0) FROM system.metrics WHERE metric = 'ZooKeeperSession') AS sessions,
  (SELECT coalesce(value, 0) FROM system.metrics WHERE metric = 'ZooKeeperWatch') AS watches,
  (SELECT coalesce(value, 0) FROM system.metrics WHERE metric = 'ZooKeeperRequest') AS requests,
  (SELECT coalesce(value, 0) FROM system.metrics WHERE metric = 'ZooKeeperHardwareExceptions') AS hardware_exceptions,
  (SELECT coalesce(value, 0) FROM system.metrics WHERE metric = 'ZooKeeperSoftwareExceptions') AS software_exceptions,
  (SELECT coalesce(value, 0) FROM system.metrics WHERE metric = 'ZooKeeperUserExceptions') AS user_exceptions
`;

// Get ZooKeeper event counts
export const KEEPER_EVENTS_QUERY = `
SELECT
  (SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperInit') AS total_init,
  (SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperTransactions') AS total_transactions,
  (SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperCreate') AS total_creates,
  (SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperRemove') AS total_removes,
  (SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperExists') AS total_exists,
  (SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperGet') AS total_gets,
  (SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperSet') AS total_sets,
  (SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperList') AS total_lists,
  (SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperMulti') AS total_multi,
  (SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperWaitMicroseconds') AS wait_microseconds
`;

// Get ZooKeeper health status
export const KEEPER_HEALTH_QUERY = `
SELECT
  (SELECT coalesce(value, 0) FROM system.metrics WHERE metric = 'ZooKeeperSession') > 0 AS is_connected,
  (SELECT coalesce(value, 0) FROM system.metrics WHERE metric = 'ZooKeeperHardwareExceptions') AS hardware_exceptions,
  (SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperWaitMicroseconds') /
    nullIf((SELECT coalesce(value, 0) FROM system.events WHERE event = 'ZooKeeperTransactions'), 0) AS avg_latency_us
`;

// =============================================================================
// Query Performance Queries
// =============================================================================

// Legacy aliases for backward compatibility

// =============================================================================
// Cluster Nodes Queries
// =============================================================================

// Get all cluster nodes with status
export const CLUSTER_NODES_QUERY = `
SELECT
  cluster,
  shard_num,
  replica_num,
  host_name,
  host_address,
  port,
  is_local,
  coalesce(is_active, 1) AS is_active,
  errors_count,
  slowdowns_count,
  estimated_recovery_time
FROM system.clusters
ORDER BY cluster, shard_num, replica_num
`;

// Get cluster summary
export const CLUSTER_SUMMARY_QUERY = `
SELECT
  count() AS total_nodes,
  countIf(coalesce(is_active, 1) = 1) AS active_nodes,
  countIf(coalesce(is_active, 0) = 0) AS inactive_nodes,
  max(shard_num) AS total_shards,
  max(replica_num) AS max_replicas,
  sum(errors_count) AS total_errors,
  countDistinct(cluster) AS cluster_count
FROM system.clusters
`;

// Get nodes by cluster name
export const getClusterNodesQuery = (clusterName: string) => `
SELECT
  cluster,
  shard_num,
  replica_num,
  host_name,
  host_address,
  port,
  is_local,
  coalesce(is_active, 1) AS is_active,
  errors_count,
  slowdowns_count,
  estimated_recovery_time
FROM system.clusters
WHERE cluster = '${clusterName}'
ORDER BY shard_num, replica_num
`;

// =============================================================================
// Dashboard Time-Series Queries (ClickHouse Cloud Style)
//
// Uses ClickHouse native typed query parameters ({from:DateTime64}, {to:DateTime64},
// {rounding:UInt32}) matching the official StorageSystemDashboards.cpp reference.
//
// These queries support both single-node and cluster modes.
// For clusters, they return per-node data with hostname (matching CH "Overview (host)").
//
// Reference: https://github.com/ClickHouse/ClickHouse/blob/089a11d9ad8cf90c7c62d167bdedbcc994abf5b6/src/Storages/System/StorageSystemDashboards.cpp
// =============================================================================

/**
 * Return type for dashboard query functions.
 * Contains both the SQL template with {param:Type} placeholders
 * and the actual parameter values to pass to ClickHouse.
 */
export type DashboardQuery = {
  query: string;
  query_params: {
    from: string; // ISO datetime string
    to: string; // ISO datetime string
    rounding: number; // Interval in seconds
  };
};

/**
 * Compute appropriate rounding interval (seconds) based on time range duration.
 * Targets ~300-500 data points per chart for readable density.
 * Less aggressive rounding preserves detail when metric_log has limited data.
 */
export const computeRounding = (durationMs: number): number => {
  const seconds = durationMs / 1000;
  if (seconds <= 600) return 1; // ≤10 min: per-second
  if (seconds <= 1800) return 5; // ≤30 min: 5s intervals
  if (seconds <= 7200) return 30; // ≤2h: 30s intervals (~240 points)
  if (seconds <= 86400) return 60; // ≤24h: 1 min intervals (~1440 max)
  if (seconds <= 259200) return 300; // ≤3d: 5 min intervals
  return 600; // >3d: 10 min intervals
};

// Common WHERE clause using typed String parameters with parseDateTimeBestEffort for timezone-safe parsing.
// ClickHouse's DateTime64 param type rejects trailing 'Z', so we use String + parseDateTimeBestEffort().
const TIME_RANGE_WHERE = `event_date >= toDate(parseDateTimeBestEffort({from:String})) AND event_date <= toDate(parseDateTimeBestEffort({to:String}))
  AND event_time >= parseDateTimeBestEffort({from:String}) AND event_time <= parseDateTimeBestEffort({to:String})`;

// Helper to create single-node or cluster DashboardQuery
const createDashboardQuery = (
  singleNodeSql: string,
  clusterSql: (cluster: string) => string,
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => ({
  query: clusterName ? clusterSql(clusterName) : singleNodeSql,
  query_params: { from, to, rounding },
});

// --- ClickHouse Specific Metrics ---

// Queries per second (CH ref: avg(ProfileEvent_Query) from metric_log)
export const getDashboardQueriesPerSecQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(ProfileEvent_Query) AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(ProfileEvent_Query) AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Queries running (CH ref: avg(CurrentMetric_Query) from metric_log)
export const getDashboardQueriesRunningQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(CurrentMetric_Query) AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(CurrentMetric_Query) AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Merges running (CH ref: avg(CurrentMetric_Merge) from metric_log)
export const getDashboardMergesRunningQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(CurrentMetric_Merge) AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(CurrentMetric_Merge) AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Selected rows per second (CH ref: avg(ProfileEvent_SelectedRows) from metric_log)
export const getDashboardSelectedRowsQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(ProfileEvent_SelectedRows) AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(ProfileEvent_SelectedRows) AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Inserted rows per second (CH ref: avg(ProfileEvent_InsertedRows) from metric_log)
export const getDashboardInsertedRowsQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(ProfileEvent_InsertedRows) AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(ProfileEvent_InsertedRows) AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Max parts per partition (CH ref: max(value) from asynchronous_metric_log where metric = 'MaxPartCountForPartition')
export const getDashboardMaxPartsQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  max(value) AS value
FROM merge('system', '^asynchronous_metric_log')
WHERE ${TIME_RANGE_WHERE}
  AND metric = 'MaxPartCountForPartition'
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  max(value) AS value
FROM clusterAllReplicas('${c}', merge('system', '^asynchronous_metric_log'))
WHERE ${TIME_RANGE_WHERE}
  AND metric = 'MaxPartCountForPartition'
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// --- System Health Specific Metrics ---

// Memory tracked (CH ref: avg(CurrentMetric_MemoryTracking) from metric_log)
export const getDashboardMemoryQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(CurrentMetric_MemoryTracking) AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(CurrentMetric_MemoryTracking) AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// OS CPU Usage (Userspace) (CH ref: avg(value) from asynchronous_metric_log where metric = 'OSUserTimeNormalized')
export const getDashboardCPUQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(value) AS value
FROM merge('system', '^asynchronous_metric_log')
WHERE ${TIME_RANGE_WHERE}
  AND metric = 'OSUserTimeNormalized'
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(value) AS value
FROM clusterAllReplicas('${c}', merge('system', '^asynchronous_metric_log'))
WHERE ${TIME_RANGE_WHERE}
  AND metric = 'OSUserTimeNormalized'
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// IO Wait (CH ref: avg(ProfileEvent_OSIOWaitMicroseconds) / 1000000 from metric_log)
export const getDashboardIOWaitQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(ProfileEvent_OSIOWaitMicroseconds) / 1000000 AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(ProfileEvent_OSIOWaitMicroseconds) / 1000000 AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Filesystem used (bytes) — from asynchronous_metric_log
export const getDashboardFilesystemQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(value) AS value
FROM merge('system', '^asynchronous_metric_log')
WHERE ${TIME_RANGE_WHERE}
  AND metric = 'FilesystemMainPathUsedBytes'
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(value) AS value
FROM clusterAllReplicas('${c}', merge('system', '^asynchronous_metric_log'))
WHERE ${TIME_RANGE_WHERE}
  AND metric = 'FilesystemMainPathUsedBytes'
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Network received bytes/sec — from asynchronous_metric_log
export const getDashboardNetworkQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(value) AS value
FROM merge('system', '^asynchronous_metric_log')
WHERE ${TIME_RANGE_WHERE}
  AND metric LIKE 'NetworkReceiveBytes%'
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(value) AS value
FROM clusterAllReplicas('${c}', merge('system', '^asynchronous_metric_log'))
WHERE ${TIME_RANGE_WHERE}
  AND metric LIKE 'NetworkReceiveBytes%'
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// OS CPU Usage (Kernel) (CH ref: avg(value) from asynchronous_metric_log where metric = 'OSSystemTimeNormalized')
export const getDashboardCPUKernelQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(value) AS value
FROM merge('system', '^asynchronous_metric_log')
WHERE ${TIME_RANGE_WHERE}
  AND metric = 'OSSystemTimeNormalized'
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(value) AS value
FROM clusterAllReplicas('${c}', merge('system', '^asynchronous_metric_log'))
WHERE ${TIME_RANGE_WHERE}
  AND metric = 'OSSystemTimeNormalized'
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Network send bytes/sec (CH ref: avg(value) from asynchronous_metric_log where metric LIKE 'NetworkSendBytes%')
export const getDashboardNetworkSendQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(value) AS value
FROM merge('system', '^asynchronous_metric_log')
WHERE ${TIME_RANGE_WHERE}
  AND metric LIKE 'NetworkSendBytes%'
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(value) AS value
FROM clusterAllReplicas('${c}', merge('system', '^asynchronous_metric_log'))
WHERE ${TIME_RANGE_WHERE}
  AND metric LIKE 'NetworkSendBytes%'
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Concurrent network connections (CH ref: avg(CurrentMetric_TCPConnection + CurrentMetric_HTTPConnection + CurrentMetric_MySQLConnection) from metric_log)
export const getDashboardNetworkConnectionsQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(CurrentMetric_TCPConnection + CurrentMetric_HTTPConnection + CurrentMetric_MySQLConnection) AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(CurrentMetric_TCPConnection + CurrentMetric_HTTPConnection + CurrentMetric_MySQLConnection) AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Selected bytes/sec (CH ref: avg(ProfileEvent_SelectedBytes) from metric_log)
export const getDashboardSelectedBytesQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(ProfileEvent_SelectedBytes) AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(ProfileEvent_SelectedBytes) AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Inserted bytes/sec (CH ref: avg(ProfileEvent_InsertedBytes) from metric_log)
export const getDashboardInsertedBytesQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(ProfileEvent_InsertedBytes) AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(ProfileEvent_InsertedBytes) AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Read from disk bytes/sec (CH ref: avg(ProfileEvent_OSReadBytes) from metric_log)
export const getDashboardDiskReadQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(ProfileEvent_OSReadBytes) AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(ProfileEvent_OSReadBytes) AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};

// Written to disk bytes/sec (CH ref: avg(ProfileEvent_OSWriteBytes) from metric_log)
export const getDashboardDiskWriteQuery = (
  from: string,
  to: string,
  rounding: number,
  clusterName?: string,
): DashboardQuery => {
  const singleNode = `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostName() AS node,
  avg(ProfileEvent_OSWriteBytes) AS value
FROM merge('system', '^metric_log')
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
`;
  const cluster = (c: string) => `
SELECT
  toStartOfInterval(event_time, INTERVAL {rounding:UInt32} SECOND) AS t,
  hostname AS node,
  avg(ProfileEvent_OSWriteBytes) AS value
FROM clusterAllReplicas('${c}', merge('system', '^metric_log'))
WHERE ${TIME_RANGE_WHERE}
GROUP BY t, node
ORDER BY t, node
SETTINGS skip_unavailable_shards = 1
`;
  return createDashboardQuery(
    singleNode,
    cluster,
    from,
    to,
    rounding,
    clusterName,
  );
};
