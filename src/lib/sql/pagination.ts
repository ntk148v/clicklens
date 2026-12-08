/** Wrap read queries only when pagination preserves their top-level clauses. */
export function wrapWithPagination(
  sql: string,
  pageSize: number,
  offset: number,
): string | null {
  const trimmed = sql.trim().replace(/;$/, "");
  let topLevel = "";
  let depth = 0;

  for (let i = 0; i < trimmed.length; i++) {
    const char = trimmed[i];
    const next = trimmed[i + 1];
    if ((char === "-" && next === "-") || char === "#") {
      const end = trimmed.indexOf("\n", i);
      if (end === -1) break;
      topLevel += " ";
      i = end;
      continue;
    }
    if (char === "/" && next === "*") {
      const end = trimmed.indexOf("*/", i + 2);
      if (end === -1) return null;
      topLevel += " ";
      i = end + 1;
      continue;
    }
    const dollar = char === "$" ? trimmed.slice(i).match(/^\$[a-zA-Z_0-9]*\$/)?.[0] : undefined;
    if (dollar) {
      const end = trimmed.indexOf(dollar, i + dollar.length);
      if (end === -1) return null;
      topLevel += " ";
      i = end + dollar.length - 1;
      continue;
    }
    if (char === "'" || char === '"' || char === "`") {
      const quote = char;
      let closed = false;
      while (++i < trimmed.length) {
        if (trimmed[i] === "\\") { i++; continue; }
        if (trimmed[i] === quote) {
          if (trimmed[i + 1] === quote) { i++; continue; }
          closed = true;
          break;
        }
      }
      if (!closed) return null;
      topLevel += depth === 0 && quote !== "'" ? "_quoted_identifier_" : " ";
      continue;
    }
    if (char === ";") return null;
    if (char === "(") { depth++; topLevel += " "; continue; }
    if (char === ")") { if (--depth < 0) return null; topLevel += " "; continue; }
    topLevel += depth === 0 ? char : " ";
  }

  if (depth !== 0 || !/^\s*(?:WITH|SELECT)\b/i.test(topLevel)) return null;
  if (/\bFORMAT\s+[A-Za-z0-9_]+\s*$/i.test(topLevel)) return null;
  if (/(?:^|[\s)])SETTINGS(?![.\w])\s+[A-Za-z_][A-Za-z0-9_]*\s*=/i.test(topLevel)) return null;
  return `SELECT * FROM (\n${trimmed}\n) LIMIT ${pageSize} OFFSET ${offset}`;
}
