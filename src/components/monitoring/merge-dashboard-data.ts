import type { DashboardResponse, TimeSeriesPoint } from "@/services/monitoring";

/**
 * Helper to merge new incremental data into existing dashboard data
 */
export function mergeDashboardData(
  current: DashboardResponse,
  incoming: DashboardResponse,
): DashboardResponse {
  // Helper to merge a specific time series array
  const mergeSeries = (
    curr: TimeSeriesPoint[],
    inc: TimeSeriesPoint[],
  ): TimeSeriesPoint[] => {
    if (!curr?.length) return inc || [];
    if (!inc?.length) return curr || [];

    // Fast path: If incoming is completely newer, just concat
    // (Assumes data from ClickHouse is already sorted by time)
    if (curr[curr.length - 1].t < inc[0].t) {
      return curr.concat(inc);
    }

    // Merge with dictionary (faster allocation than Map for strings)
    const dict: Record<string, TimeSeriesPoint> = {};

    for (let i = 0; i < curr.length; i++) {
      const p = curr[i];
      dict[`${p.t}-${p.node}`] = p;
    }
    for (let i = 0; i < inc.length; i++) {
      const p = inc[i];
      dict[`${p.t}-${p.node}`] = p;
    }

    // Sort by ISO string lexicographically instead of expensive new Date()
    return Object.values(dict).sort((a, b) =>
      a.t < b.t ? -1 : a.t > b.t ? 1 : 0,
    );
  };

  return {
    ...incoming, // Take latest server info, cluster info, etc.
    clickhouse: {
      queriesPerSec: mergeSeries(
        current.clickhouse.queriesPerSec,
        incoming.clickhouse.queriesPerSec,
      ),
      queriesRunning: mergeSeries(
        current.clickhouse.queriesRunning,
        incoming.clickhouse.queriesRunning,
      ),
      mergesRunning: mergeSeries(
        current.clickhouse.mergesRunning,
        incoming.clickhouse.mergesRunning,
      ),
      selectedRowsPerSec: mergeSeries(
        current.clickhouse.selectedRowsPerSec,
        incoming.clickhouse.selectedRowsPerSec,
      ),
      insertedRowsPerSec: mergeSeries(
        current.clickhouse.insertedRowsPerSec,
        incoming.clickhouse.insertedRowsPerSec,
      ),
      selectedBytesPerSec: mergeSeries(
        current.clickhouse.selectedBytesPerSec,
        incoming.clickhouse.selectedBytesPerSec,
      ),
      insertedBytesPerSec: mergeSeries(
        current.clickhouse.insertedBytesPerSec,
        incoming.clickhouse.insertedBytesPerSec,
      ),
      maxPartsPerPartition: mergeSeries(
        current.clickhouse.maxPartsPerPartition,
        incoming.clickhouse.maxPartsPerPartition,
      ),
    },
    systemHealth: {
      memoryTracked: mergeSeries(
        current.systemHealth.memoryTracked,
        incoming.systemHealth.memoryTracked,
      ),
      cpuUsage: mergeSeries(
        current.systemHealth.cpuUsage,
        incoming.systemHealth.cpuUsage,
      ),
      cpuKernel: mergeSeries(
        current.systemHealth.cpuKernel,
        incoming.systemHealth.cpuKernel,
      ),
      ioWait: mergeSeries(
        current.systemHealth.ioWait,
        incoming.systemHealth.ioWait,
      ),
      filesystemUsed: mergeSeries(
        current.systemHealth.filesystemUsed,
        incoming.systemHealth.filesystemUsed,
      ),
      networkReceived: mergeSeries(
        current.systemHealth.networkReceived,
        incoming.systemHealth.networkReceived,
      ),
      networkSent: mergeSeries(
        current.systemHealth.networkSent,
        incoming.systemHealth.networkSent,
      ),
      networkConnections: mergeSeries(
        current.systemHealth.networkConnections,
        incoming.systemHealth.networkConnections,
      ),
      diskRead: mergeSeries(
        current.systemHealth.diskRead,
        incoming.systemHealth.diskRead,
      ),
      diskWrite: mergeSeries(
        current.systemHealth.diskWrite,
        incoming.systemHealth.diskWrite,
      ),
    },
  };
}
