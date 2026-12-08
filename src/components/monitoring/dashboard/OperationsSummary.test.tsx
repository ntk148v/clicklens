import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { OperationsSummary } from "./OperationsSummary";

const server = { hostname: "node-1", version: "25.1", uptime: 60 };

describe("OperationsSummary", () => {
  it("shows cluster and health status and reveals details", () => {
    render(
      <OperationsSummary
        server={server}
        cluster={{ name: "analytics", activeNodes: 1, totalNodes: 2, inactiveNodes: 1, totalShards: 1, nodes: [] }}
        health={{ overallStatus: "warning", checks: [{ name: "Replication", status: "warning" }] }}
        healthLoading={false}
      />,
    );
    const disclosure = screen.getByText("View health checks");
    const summary = disclosure.closest("summary")!;
    expect(within(summary).getByText("analytics")).toBeInTheDocument();
    expect(within(summary).getByText("1 / 2")).toBeInTheDocument();
    expect(within(summary).getByText("Warning")).toBeInTheDocument();
    expect(disclosure.closest("details")).not.toHaveAttribute("open");
    fireEvent.click(disclosure);
    expect(disclosure.closest("details")).toHaveAttribute("open");
    expect(screen.getByText("Replication")).toBeVisible();
    expect(screen.queryByText("Cluster: analytics")).toBeNull();
  });

  it("identifies a single server without inventing cluster counts", () => {
    render(<OperationsSummary server={server} health={null} healthLoading={false} />);
    const summary = screen.getByText("View health checks").closest("summary")!;
    expect(within(summary).getByText("node-1")).toBeInTheDocument();
    expect(within(summary).getByText("25.1")).toBeInTheDocument();
    expect(within(summary).queryByText("Nodes active")).toBeNull();
    expect(within(summary).getByText("Unknown")).toBeInTheDocument();
  });
});
