import { describe, test, expect } from "bun:test";
import { wrapWithPagination } from "./pagination";

describe("wrapWithPagination", () => {
  test("wraps a plain SELECT, keeping a trailing line comment intact", () => {
    expect(wrapWithPagination("SELECT 1 -- note", 100, 0)).toBe(
      "SELECT * FROM (\nSELECT 1 -- note\n) LIMIT 100 OFFSET 0",
    );
  });

  test("removes one trailing semicolon before wrapping", () => {
    expect(wrapWithPagination("SELECT 1;", 100, 200)).toBe(
      "SELECT * FROM (\nSELECT 1\n) LIMIT 100 OFFSET 200",
    );
  });

  test("returns null when a semicolon remains after trimming one", () => {
    expect(wrapWithPagination("SELECT 1; -- x", 100, 0)).toBeNull();
  });

  test("returns null when the statement ends with FORMAT", () => {
    expect(wrapWithPagination("SELECT 1 FORMAT JSON", 100, 0)).toBeNull();
    expect(wrapWithPagination("SELECT 1 FORMAT `JSON`", 100, 0)).toBeNull();
  });

  test("returns null when SETTINGS appears after the last closing paren", () => {
    expect(wrapWithPagination("SELECT 1 SETTINGS max_threads = 1", 100, 0)).toBeNull();
  });

  test("wraps queries where SETTINGS is an identifier, not a clause", () => {
    expect(wrapWithPagination("SELECT settings FROM t", 100, 0)).not.toBeNull();
    expect(wrapWithPagination("SELECT count(), settings FROM t", 100, 0)).not.toBeNull();
    expect(wrapWithPagination("SELECT * FROM system.settings", 100, 0)).not.toBeNull();
    expect(
      wrapWithPagination("SELECT * FROM system.settings WHERE name = 'max_threads'", 100, 0),
    ).not.toBeNull();
    expect(wrapWithPagination("select 1", 100, 0)).not.toBeNull();
    expect(wrapWithPagination("SELECT count() FROM t GROUP BY a ORDER BY b", 100, 0)).not.toBeNull();
    expect(wrapWithPagination("SELECT settings_x FROM t", 100, 0)).not.toBeNull();
  });

  test("returns null for real SETTINGS clauses, with or without spaces", () => {
    expect(wrapWithPagination("SELECT 1 SETTINGS max_threads = 1", 100, 0)).toBeNull();
    expect(wrapWithPagination("SELECT 1 SETTINGS max_threads=1, max_block_size = 10", 100, 0)).toBeNull();
    expect(wrapWithPagination("SELECT a FROM (SELECT 1) SETTINGS max_threads=1", 100, 0)).toBeNull();
  });

  test("ignores semicolons and keywords in strings and comments", () => {
    expect(wrapWithPagination("SELECT 'a;b' FROM system.tables", 100, 100)).toContain("OFFSET 100");
    expect(wrapWithPagination("SELECT name FROM system.tables -- FORMAT JSON", 100, 0)).not.toBeNull();
    expect(wrapWithPagination("SELECT 'SETTINGS max_threads=1'", 100, 0)).not.toBeNull();
  });

  test("detects top-level SETTINGS before parentheses in values and comments", () => {
    expect(wrapWithPagination("SELECT 1 SETTINGS log_comment = 'test)'", 100, 0)).toBeNull();
    expect(wrapWithPagination("SELECT 1 SETTINGS max_threads=1 -- )", 100, 0)).toBeNull();
    expect(wrapWithPagination("SELECT 1 SETTINGS `max_threads`=1", 100, 0)).toBeNull();
    expect(wrapWithPagination('SELECT 1 SETTINGS "max_threads"=1', 100, 0)).toBeNull();
    expect(wrapWithPagination("SELECT * FROM (SELECT 1 SETTINGS max_threads=1)", 100, 0)).not.toBeNull();
  });

  test("returns null for non-SELECT statements", () => {
    expect(wrapWithPagination("SHOW TABLES", 100, 0)).toBeNull();
  });

  test("wraps a WITH statement that starts with a block comment", () => {
    expect(
      wrapWithPagination("/* c */ WITH x AS (SELECT 1) SELECT * FROM x", 10, 0),
    ).not.toBeNull();
  });
});
