import { test, expect } from "@playwright/test";
import { login } from "./utils";

test.describe("Discover histogram cache", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("reuses a histogram for the same query", async ({ page }) => {
    const url = "/api/clickhouse/discover?mode=histogram&database=system&table=query_log&timeColumn=event_time";
    const first = await page.request.get(url);
    const firstData = await first.json();
    expect(first.ok()).toBe(true);
    expect(firstData.success).toBe(true);

    const second = await page.request.get(url);
    const secondData = await second.json();
    expect(second.ok()).toBe(true);
    expect(secondData.cacheHit).toBe(true);
    expect(secondData.histogram).toEqual(firstData.histogram);
    expect(secondData.cacheAge).toBeGreaterThanOrEqual(0);
  });
});
