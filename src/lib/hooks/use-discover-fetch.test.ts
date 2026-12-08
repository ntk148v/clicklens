import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import { act, renderHook } from "@testing-library/react";
import { QueryCancellationManager } from "@/lib/clickhouse/cancellation";
import { useDiscoverFetch } from "./use-discover-fetch";

describe("useDiscoverFetch", () => {
  afterEach(() => mock.restore());

  it("reports a streamed query error to the page", async () => {
    spyOn(globalThis, "fetch").mockResolvedValue(
      new Response('{"error":"Unknown column: missing"}\n', {
        status: 200,
        headers: { "Content-Type": "application/x-ndjson" },
      }),
    );
    const onError = mock();
    const { result } = renderHook(() => useDiscoverFetch({
      cancellationManager: new QueryCancellationManager(),
      onRowsReceived: () => {},
      onClearRows: () => {},
      onMetaReceived: () => {},
      onLoadingChange: () => {},
      onError,
    }));

    await act(async () => {
      await result.current.fetchData({
        selectedDatabase: "system",
        selectedTable: "tables",
        selectedColumns: [],
        selectedTimeColumn: "",
        activeMinTime: undefined,
        activeMaxTime: undefined,
        appliedFilter: "missing = 1",
        sorting: [],
        groupBy: [],
        page: 1,
        pageSize: 100,
      });
    });

    expect(onError).toHaveBeenCalledWith("Unknown column: missing");
  });
});
