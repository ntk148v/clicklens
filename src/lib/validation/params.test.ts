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

  it("returns fallback for trailing garbage", () => {
    expect(parseIntParam("12abc", 100, 1, 1000)).toBe(100);
  });

  it("returns fallback for exponent notation", () => {
    expect(parseIntParam("1e3", 100, 1, 1000)).toBe(100);
  });

  it("trims surrounding whitespace", () => {
    expect(parseIntParam("  5 ", 100, 1, 1000)).toBe(5);
  });

  it("returns fallback for empty string", () => {
    expect(parseIntParam("", 100, 1, 1000)).toBe(100);
  });

  it("clamps an extremely long digit string to max", () => {
    expect(parseIntParam("9".repeat(400), 100, 1, 1000)).toBe(1000);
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
