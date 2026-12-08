import { test, expect } from "@playwright/test";
import { openSystemTables } from "./utils";

test.describe("Discover Error Display", () => {
  test.beforeEach(async ({ page }) => {
    await openSystemTables(page);
    await page.getByPlaceholder(/Filter with ClickHouse SQL/).fill("invalid_column = 'test'");
    await page.getByRole("button", { name: "Search", exact: true }).click();
  });

  test("shows a streamed query error", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeVisible();
    await expect(page.getByText(/invalid_column/i).first()).toBeVisible();
  });

  test("retries the failed query", async ({ page }) => {
    const retry = page.getByRole("button", { name: "Retry", exact: true });
    await expect(retry).toBeVisible();
    const request = page.waitForRequest((r) =>
      r.url().includes("/api/clickhouse/discover?") &&
      new URL(r.url()).searchParams.get("mode") === "data" &&
      new URL(r.url()).searchParams.get("filter") === "invalid_column = 'test'",
    );
    await retry.click();
    await request;
    await expect(retry).toBeVisible();
  });
});
