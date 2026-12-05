import { describe, it, expect, beforeEach, afterEach } from "bun:test";

import { clearClientCache, createClient } from "./client";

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
});
