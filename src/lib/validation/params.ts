/**
 * Query Parameter Parsing Helpers
 *
 * Safe parsing of numeric and sort query parameters for API routes.
 */

export interface SortParam {
  col: string;
  dir: "ASC" | "DESC";
}

/**
 * Parse an integer query parameter, falling back on missing/non-numeric
 * values and clamping the result to [min, max].
 */
export function parseIntParam(
  value: string | null,
  fallback: number,
  min: number,
  max: number,
): number {
  if (value === null) return fallback;
  const trimmed = value.trim();
  if (!trimmed || !/^-?\d+$/.test(trimmed)) return fallback;
  const parsed = Number.parseInt(trimmed, 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

/**
 * Parse a sort parameter of the form "col" or "col:asc|col:desc"
 * (case-insensitive direction). Defaults to DESC for a missing or
 * unrecognized direction.
 */
export function parseSortParam(value: string): SortParam {
  const [rawCol = "", rawDir = ""] = value.split(":");
  const col = rawCol.trim();
  const dir: SortParam["dir"] =
    rawDir.trim().toUpperCase() === "ASC" ? "ASC" : "DESC";
  return { col, dir };
}
