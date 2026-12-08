export interface ValidationResult {
  valid: boolean;
  error?: string;
}

const DANGEROUS_KEYWORDS = [
  'DROP',
  'DELETE',
  'ALTER',
  'TRUNCATE',
  'INSERT',
  'UPDATE',
  'CREATE',
  'ATTACH',
  'DETACH',
  'RENAME',
  'KILL',
  'SYSTEM',
  'GRANT',
  'REVOKE',
  'OPTIMIZE',
  'CHECK',
  'REPAIR',
  'MODIFY',
] as const;

const DANGEROUS_PATTERNS = [
  /;.*\S/, // semicolons followed by more SQL (multiple statements) - catches ;SELECT, ; DROP, etc.
  /--/, // SQL comments that could hide malicious code
  /\/\*[\s\S]*?\*\//, // Multi-line comments
  /`[^`]*`/, // Backtick identifiers (could be used for injection)
  /``/, // Escaped backticks
  /\$\$/, // Dollar-quoted strings
  /\\x[0-9a-fA-F]+/, // Hex-encoded characters
  /\\u[0-9a-fA-F]{4}/, // Unicode escape sequences
  /%[0-9a-fA-F]{2}/, // URL-encoded characters
] as const;

export function validateSQL(sql: string): ValidationResult {
  if (!sql || typeof sql !== 'string') {
    return { valid: false, error: 'SQL must be a non-empty string' };
  }

  const trimmedSql = sql.trim();

  if (trimmedSql.length === 0) {
    return { valid: false, error: 'SQL cannot be empty' };
  }

  // Check for dangerous keywords (case-insensitive)
  for (const keyword of DANGEROUS_KEYWORDS) {
    const regex = new RegExp(`\\b${keyword}\\b`, 'i');
    if (regex.test(trimmedSql)) {
      return {
        valid: false,
        error: `Dangerous operation not allowed: ${keyword}`,
      };
    }
  }

  // Check for dangerous patterns
  for (const pattern of DANGEROUS_PATTERNS) {
    if (pattern.test(trimmedSql)) {
      return {
        valid: false,
        error: 'Invalid SQL pattern detected',
      };
    }
  }

  // Check for multiple statements
  const statements = trimmedSql.split(';').filter((s) => s.trim());
  if (statements.length > 1) {
    return {
      valid: false,
      error: 'Multiple SQL statements are not allowed',
    };
  }

  // Check for suspicious function calls
  const suspiciousFunctions = [
    'eval',
    'exec',
    'system',
    'shell_exec',
    'passthru',
    'popen',
    'proc_open',
  ];
  for (const func of suspiciousFunctions) {
    const regex = new RegExp(`\\b${func}\\s*\\(`, 'i');
    if (regex.test(trimmedSql)) {
      return {
        valid: false,
        error: `Suspicious function call detected: ${func}`,
      };
    }
  }

  // Check for file operations
  const fileOperations = [
    'file',
    'readfile',
    'writefile',
    'load_file',
    'into outfile',
    'dumpfile',
  ];
  for (const op of fileOperations) {
    const regex = new RegExp(`\\b${op}\\b`, 'i');
    if (regex.test(trimmedSql)) {
      return {
        valid: false,
        error: `File operation not allowed: ${op}`,
      };
    }
  }

  return { valid: true };
}

export function validateFilter(filter: string): ValidationResult {
  if (!filter || typeof filter !== 'string') {
    return { valid: true }; // Empty filter is valid
  }

  const trimmedFilter = filter.trim();

  if (trimmedFilter.length === 0) {
    return { valid: true };
  }

  // One left-to-right scan (single, backtick and double quotes): whichever quote opens first consumes its own
  // body. Literal and identifier contents are data, not SQL, so they are
  // replaced with a placeholder before the pattern and keyword checks.
  // An unterminated quote is rejected - fail closed.
  // Outside quotes, anything that ClickHouse may lex as a string, identifier
  // or comment opener the scanner does not model is rejected - fail closed:
  // `$` (heredoc $tag$...$tag$), `\`, non-ASCII (Unicode quotes), and
  // comments (`--`, `/*`, `#`).
  let masked = '';
  let i = 0;
  while (i < trimmedFilter.length) {
    const ch = trimmedFilter[i];
    if (ch !== "'" && ch !== '`' && ch !== '"') {
      if (ch === '$' || ch === '\\' || ch > '\x7f') {
        return { valid: false, error: `Unsupported character in filter: ${ch}` };
      }
      const pair = trimmedFilter.slice(i, i + 2);
      if (ch === '#' || pair === '--' || pair === '/*') {
        return { valid: false, error: 'Comments are not allowed in filter' };
      }
      masked += ch;
      i++;
      continue;
    }
    let j = i + 1;
    let closed = false;
    while (j < trimmedFilter.length) {
      const c = trimmedFilter[j];
      if (c === '\\') {
        j += 2;
      } else if (c === ch) {
        if (trimmedFilter[j + 1] === ch) {
          j += 2;
        } else {
          closed = true;
          break;
        }
      } else {
        j++;
      }
    }
    if (!closed) {
      return { valid: false, error: 'Unterminated quote' };
    }
    masked += ch === "'" ? "'x'" : '_id';
    i = j + 1;
  }

  return validateSQL(masked);
}

export function sanitizeColumnName(column: string): string {
  if (!column || typeof column !== 'string') {
    throw new Error('Column name must be a non-empty string');
  }

  const trimmed = column.trim();

  if (trimmed.length === 0) {
    throw new Error('Column name must be a non-empty string');
  }

  // Check for dangerous patterns
  if (/[;'"`]/.test(trimmed)) {
    throw new Error('Column name contains invalid characters');
  }

  // Check for SQL keywords (case-insensitive)
  const sqlKeywords = [
    'SELECT',
    'FROM',
    'WHERE',
    'GROUP',
    'ORDER',
    'BY',
    'LIMIT',
    'OFFSET',
    'JOIN',
    'UNION',
    'INSERT',
    'UPDATE',
    'DELETE',
    'DROP',
    'ALTER',
    'CREATE',
  ];
  const upperTrimmed = trimmed.toUpperCase();
  if (sqlKeywords.includes(upperTrimmed)) {
    throw new Error(`Column name cannot be a SQL keyword: ${trimmed}`);
  }

  return trimmed;
}