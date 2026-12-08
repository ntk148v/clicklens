import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import { act, render, waitFor } from "@testing-library/react";

const data = {
  server: { hostname: "node", version: "1", uptime: 60 },
  nodes: ["node"],
  clickhouse: { queriesPerSec: [], queriesRunning: [], mergesRunning: [], selectedRowsPerSec: [], insertedRowsPerSec: [], selectedBytesPerSec: [], insertedBytesPerSec: [], maxPartsPerPartition: [] },
  systemHealth: { memoryTracked: [], cpuUsage: [], cpuKernel: [], ioWait: [], filesystemUsed: [], networkReceived: [], networkSent: [], networkConnections: [], diskRead: [], diskWrite: [] },
};
const fetchApi = mock(async () => ({ json: async () => ({ success: true, data }) }));
mock.module("@/lib/api/client", () => ({ fetchApi }));
mock.module("@/components/auth", () => ({ useAuth: () => ({ permissions: { canViewProcesses: false } }) }));
mock.module("@/lib/hooks/use-monitoring", () => ({ useHealthChecks: () => ({ data: null, isLoading: false }) }));
mock.module("@/components/monitoring/dashboard", () => ({ MetricsGrid: () => null }));
mock.module("@/components/monitoring/dashboard/OperationsSummary", () => ({ OperationsSummary: () => null }));
mock.module("@/components/monitoring/dashboard/LiveQueries", () => ({ LiveQueries: () => null }));
const { OverviewTab } = await import("./OverviewTab");

afterEach(() => { mock.restore(); fetchApi.mockClear(); });

describe("overview refresh", () => {
  it("refreshes charts at the selected interval without changing an absolute time range", async () => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    let tick: (() => void) | undefined;
    const interval = spyOn(window, "setInterval").mockImplementation(((callback: () => void) => { tick = callback; return 1; }) as typeof window.setInterval);
    render(<OverviewTab initialData={data} refreshInterval={5000} timeRange={{ type: "absolute", from: "2025-01-01T00:00:00Z", to: "2025-01-01T01:00:00Z", label: "Selected range" }} />);
    await waitFor(() => expect(fetchApi).toHaveBeenCalledTimes(1));
    expect(interval).toHaveBeenCalledWith(expect.any(Function), 5000);
    expect(tick).toBeDefined();
    await act(async () => { tick?.(); });
    await waitFor(() => expect(fetchApi).toHaveBeenCalledTimes(2));
    const url = String(fetchApi.mock.calls[1][0]);
    expect(url).toContain("from=2025-01-01");
    expect(url).not.toContain("minTime=");
  });
});
