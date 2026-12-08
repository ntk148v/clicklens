import { describe, expect, it } from "bun:test";
import type { DashboardResponse, TimeSeriesPoint } from "@/services/monitoring";
import { mergeDashboardData } from "./merge-dashboard-data";

function dashboard(points: TimeSeriesPoint[]): DashboardResponse {
  return {
    server: { uptime: 0, version: "1", hostname: "node" }, nodes: ["node"],
    clickhouse: { queriesPerSec: points, queriesRunning: [], mergesRunning: [], selectedRowsPerSec: [], insertedRowsPerSec: [], selectedBytesPerSec: [], insertedBytesPerSec: [], maxPartsPerPartition: [] },
    systemHealth: { memoryTracked: [], cpuUsage: [], cpuKernel: [], ioWait: [], filesystemUsed: [], networkReceived: [], networkSent: [], networkConnections: [], diskRead: [], diskWrite: [] },
  };
}

describe("mergeDashboardData", () => {
  it("keeps incremental samples within the selected rolling window", () => {
    const point = (t: string, value: number) => ({ t, value, node: "node" });
    const result = mergeDashboardData(
      dashboard([point("2025-01-01 10:00:00", 1), point("2025-01-01 10:30:00", 2)]),
      dashboard([point("2025-01-01 11:10:00", 3)]),
      60 * 60 * 1000,
    );
    expect(result.clickhouse.queriesPerSec.map((item) => item.value)).toEqual([2, 3]);
  });
});
