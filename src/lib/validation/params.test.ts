import { describe, expect, it } from "bun:test";
import { parseIntParam, parseSortParam } from "./params";

describe("parseIntParam", () => {
  it("returns fallback for non-numeric value", () => {
    expect(parseIntParam("abc", 100, 1, 1000)).toBe(100);
  });

  it("clamps below min", () => {
    expect(parseIntParam("-5", 0, 0, 1_000_000)).toBe(0);
  });

  it("clamps above max", () => {
    expect(parseIntParam("5000", 100, 1, 1000)).toBe(1000);
  });

  it("returns fallback for missing value", () => {
    expect(parseIntParam(null, 100, 1, 1000)).toBe(100);
  });
});

describe("parseSortParam", () => {
  it("defaults to DESC when no direction given", () => {
    expect(parseSortParam("ts")).toEqual({ col: "ts", dir: "DESC" });
  });

  it("parses asc direction case-insensitively", () => {
    expect(parseSortParam("ts:asc")).toEqual({ col: "ts", dir: "ASC" });
  });

  it("falls back to DESC for unknown direction", () => {
    expect(parseSortParam("ts:bogus")).toEqual({ col: "ts", dir: "DESC" });
  });
});
