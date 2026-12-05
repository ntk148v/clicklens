/**
 * Safe pagination wrapper for query results.
 *
 * Wrapping arbitrary SQL in `SELECT * FROM (...) LIMIT ... OFFSET ...` can
 * break the inner statement or change its meaning. This module decides whether
 * a statement can be safely paginated and produces the wrapped SQL.
 */

/** Leading whitespace, `-- ...` line comments, and `/* ... *\/` block comments. */
const LEADING_TRIVIA_REGEX = /(?:--.*?(?:\n|$)|\/\*[\s\S]*?\*\/|\s)+/y;

/** Trailing whitespace and comments, after a `FORMAT <name>` clause. */
const TRAILING_FORMAT_REGEX = /\bFORMAT\s+[A-Za-z0-9_]+\s*(?:--.*?(?:\n|$)|\/\*[\s\S]*?\*\/|\s)*$/i;

/**
 * A real `SETTINGS key = value` clause: the SETTINGS keyword preceded by
 * whitespace or `)` (never a `.`, so `system.settings` does not match),
 * followed by whitespace, an identifier and `=` (e.g. `SETTINGS max_threads = 1`).
 */
const SETTINGS_CLAUSE_REGEX = /(?:^|[\s)])SETTINGS(?![.\w])\s+[A-Za-z_][A-Za-z0-9_]*\s*=/i;

/** First keyword must be SELECT or WITH (case-insensitive). */
const FIRST_KEYWORD_REGEX = /^(?:WITH|SELECT)\b/i;

function stripLeadingTrivia(sql: string): string {
  LEADING_TRIVIA_REGEX.lastIndex = 0;
  const match = LEADING_TRIVIA_REGEX.exec(sql);
  return match ? sql.slice(match[0].length) : sql;
}

/**
 * Returns the SQL wrapped for pagination, or null when the statement must run
 * without pagination (non-SELECT/WITH, extra semicolons, FORMAT or SETTINGS
 * clauses that wrapping would break or bypass).
 */
export function wrapWithPagination(
  sql: string,
  pageSize: number,
  offset: number,
): string | null {
  const trimmed = sql.trim().replace(/;$/, "");

  const firstKeyword = stripLeadingTrivia(trimmed);
  if (!FIRST_KEYWORD_REGEX.test(firstKeyword)) return null;

  if (trimmed.includes(";")) return null;
  if (TRAILING_FORMAT_REGEX.test(trimmed)) return null;

  const lastParenIndex = trimmed.lastIndexOf(")");
  const afterLastParen = lastParenIndex === -1 ? trimmed : trimmed.slice(lastParenIndex + 1);
  if (SETTINGS_CLAUSE_REGEX.test(afterLastParen)) return null;

  return `SELECT * FROM (\n${trimmed}\n) LIMIT ${pageSize} OFFSET ${offset}`;
}
