import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";

import {
  ClickHouseClientImpl,
  clearClientCache,
  createClient,
} from "./client";

describe("createClient cache key", () => {
  const base = {
    host: "h",
    port: 8123,
    secure: false,
    verifySsl: true,
    username: "u",
    password: "a",
    database: "default",
  };

  beforeEach(() => {
    clearClientCache();
  });

  afterEach(() => {
    clearClientCache();
  });

  it("returns a different client for a different password", () => {
    const a = createClient(base);
    const b = createClient({ ...base, password: "b" });
    expect(a).not.toBe(b);
    expect(createClient(base)).toBe(a);
  });

  it("does not leak an unhandled rejection when close fails", async () => {
    const closeSpy = spyOn(ClickHouseClientImpl.prototype, "close").mockRejectedValue(
      new Error("close failed"),
    );
    const unhandled: unknown[] = [];
    const onUnhandled = (e: unknown) => unhandled.push(e);
    process.on("unhandledRejection", onUnhandled);
    try {
      createClient(base);
      clearClientCache();
      await new Promise((r) => setTimeout(r, 10));
      expect(closeSpy).toHaveBeenCalled();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
      closeSpy.mockRestore();
    }
  });
});
