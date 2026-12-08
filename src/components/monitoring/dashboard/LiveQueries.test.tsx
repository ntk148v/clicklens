import { describe, expect, it, mock } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";

const refetch = mock(() => Promise.resolve());
const useRunningQueries = mock(() => ({
  data: null as Array<{ query_id: string; query: string; user: string; elapsed: number }> | null,
  isLoading: false,
  error: null as string | null,
  refetch,
}));

mock.module("@/lib/hooks/use-query-analytics", () => ({ useRunningQueries }));
const { LiveQueries } = await import("./LiveQueries");

describe("LiveQueries", () => {
  it("shows a loading state", () => {
    useRunningQueries.mockReturnValueOnce({ data: null, isLoading: true, error: null, refetch });
    render(<LiveQueries refreshInterval={5000} />);
    expect(screen.getByText("Loading running queries…")).toBeInTheDocument();
    expect(useRunningQueries).toHaveBeenLastCalledWith(5000, true);
  });

  it("shows an empty state", () => {
    useRunningQueries.mockReturnValueOnce({ data: [], isLoading: false, error: null, refetch });
    render(<LiveQueries refreshInterval={0} />);
    expect(screen.getByText("No running queries.")).toBeInTheDocument();
  });

  it("shows an error and allows a retry", () => {
    useRunningQueries.mockReturnValueOnce({ data: null, isLoading: false, error: "Unavailable", refetch });
    render(<LiveQueries refreshInterval={0} />);
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("shows at most five queries and links to the full view", () => {
    const data = Array.from({ length: 6 }, (_, i) => ({ query_id: String(i), query: `SELECT ${i}`, user: "analyst", elapsed: i }));
    useRunningQueries.mockReturnValueOnce({ data, isLoading: false, error: null, refetch });
    render(<LiveQueries refreshInterval={0} />);
    expect(screen.getByText("SELECT 0")).toBeInTheDocument();
    expect(screen.queryByText("SELECT 5")).toBeNull();
    expect(screen.getByRole("link", { name: "View all running queries" })).toHaveAttribute("href", "/queries/running");
  });
});
