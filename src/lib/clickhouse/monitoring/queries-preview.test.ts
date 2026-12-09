import { describe, expect, it } from "bun:test";
import { getRunningQueriesQuery } from "./queries";

describe("running query preview", () => {
  it("limits the preview without limiting the full query list", () => {
    expect(getRunningQueriesQuery(undefined, true)).toMatch(/LIMIT 5\b/);
    expect(getRunningQueriesQuery()).not.toMatch(/LIMIT 5\b/);
  });
});
