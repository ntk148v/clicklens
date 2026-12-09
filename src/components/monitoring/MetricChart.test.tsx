import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { MetricChart } from "./MetricChart";

describe("MetricChart latest sample", () => {
  it("shows the latest real sample when requested", () => {
    render(<MetricChart title="Queries/sec" data={[{ timestamp: "2025-01-01 10:00:00", value: 2 }, { timestamp: "2025-01-01 10:01:00", value: 7 }]} unit="/s" showLatest />);
    expect(screen.getByText("7/s")).toBeInTheDocument();
  });

  it("does not invent a value for an empty series", () => {
    render(<MetricChart title="Queries/sec" data={[]} unit="/s" showLatest />);
    expect(screen.getByText("No data available")).toBeInTheDocument();
    expect(screen.queryByText("0/s")).toBeNull();
  });
});
