import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { HealthSummary } from "./HealthSummary";

describe("HealthSummary", () => {
  it("reveals individual health checks through a focusable disclosure", () => {
    render(
      <HealthSummary
        data={{
          overallStatus: "warning",
          checks: [{ name: "Replication", status: "warning" }],
        }}
        isLoading={false}
      />,
    );

    const trigger = screen.getByRole("button", { name: /health status/i });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Replication")).toBeNull();

    trigger.focus();
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Replication")).toBeInTheDocument();
  });
});
