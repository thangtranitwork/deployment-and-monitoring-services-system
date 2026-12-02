export type EnvQuoteMode = 'auto' | 'all';

export type EnvDiagnosticCode =
  | 'MISSING_EQUALS'
  | 'EMPTY_KEY'
  | 'INVALID_KEY_CHAR'
  | 'UNCLOSED_QUOTE'
  | 'TRAILING_AFTER_QUOTE'
  | 'UNQUOTED_SPECIAL_CHARS'
  | 'DUPLICATE_KEY'
  | 'EMPTY_VALUE'
  | 'SPACES_AROUND_EQUALS'
  | 'CRLF_LINE_ENDING';

export interface EnvDiagnostic {
  line: number;
  severity: 'error' | 'warning';
  code: EnvDiagnosticCode;
  key?: string;
  message: string;
  suggestion?: string;
}

export interface EnvFormatOptions {
  quoteMode: EnvQuoteMode;
  sortKeys: boolean;
  stripEmptyLines: boolean;
  fixInvalidKeys: boolean;
}

export interface EnvFormatStats {
  totalLines: number;
  totalKeys: number;
  errorCount: number;
  warningCount: number;
  quotedCount: number;
  duplicateCount: number;
}

export interface EnvFormatResult {
  formatted: string;
  diagnostics: EnvDiagnostic[];
  stats: EnvFormatStats;
}

const VALID_KEY_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;
const SPECIAL_CHAR_REGEX = /[\s#()|&;<>`$"\\'!*?[\]{}~]/;

function extractSpecialChars(value: string): string[] {
  const found = new Set<string>();
  for (const ch of value) {
    if (SPECIAL_CHAR_REGEX.test(ch)) {
      found.add(ch === ' ' ? 'SPACE' : ch === '\t' ? 'TAB' : ch);
    }
  }
  return Array.from(found);
}

function quoteValue(value: string): string {
  if (!value.includes("'")) {
    return `'${value}'`;
  }
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\$/g, '\\$')
    .replace(/`/g, '\\`');
  return `"${escaped}"`;
}

function inspectQuotedValue(val: string): {
  isQuoted: boolean;
  closed: boolean;
  trailingAfterQuote: string;
} {
  const first = val[0];
  if (first !== "'" && first !== '"') {
    return { isQuoted: false, closed: false, trailingAfterQuote: '' };
  }

  if (first === "'") {
    const closeIdx = val.indexOf("'", 1);
    if (closeIdx === -1) {
      return { isQuoted: true, closed: false, trailingAfterQuote: '' };
    }
    const rest = val.slice(closeIdx + 1).trim();
    const trailing = rest.startsWith('#') ? '' : rest;
    return { isQuoted: true, closed: true, trailingAfterQuote: trailing };
  }

  // Double-quoted: respect backslash escapes
  let escaped = false;
  for (let i = 1; i < val.length; i++) {
    const ch = val[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      const rest = val.slice(i + 1).trim();
      const trailing = rest.startsWith('#') ? '' : rest;
      return { isQuoted: true, closed: true, trailingAfterQuote: trailing };
    }
  }

  return { isQuoted: true, closed: false, trailingAfterQuote: '' };
}

function sanitizeKey(rawKey: string): string {
  let fixed = rawKey.replace(/[^A-Za-z0-9_]/g, '_');
  if (/^[0-9]/.test(fixed)) {
    fixed = `_${fixed}`;
  }
  return fixed || '_KEY';
}

export function formatAndValidateEnv(
  rawInput: string,
  options: EnvFormatOptions
): EnvFormatResult {
  const diagnostics: EnvDiagnostic[] = [];

  if (rawInput.length === 0) {
    return {
      formatted: '',
      diagnostics: [],
      stats: {
        totalLines: 0,
        totalKeys: 0,
        errorCount: 0,
        warningCount: 0,
        quotedCount: 0,
        duplicateCount: 0,
      },
    };
  }

  const hasCRLF = rawInput.includes('\r\n');
  if (hasCRLF) {
    diagnostics.push({
      line: 1,
      severity: 'warning',
      code: 'CRLF_LINE_ENDING',
      message: 'Detected Windows CRLF line endings; normalized to LF.',
    });
  }

  const normalized = rawInput.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  // Avoid counting a trailing empty element caused by final newline
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  const seenKeys = new Map<string, number>();
  let totalKeys = 0;
  let quotedCount = 0;
  let duplicateCount = 0;

  interface EntryBlock {
    sortKey: string;
    lines: string[];
  }

  const outputLines: string[] = [];
  const sortableBlocks: EntryBlock[] = [];
  let pendingComments: string[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (trimmed === '') {
      if (!options.stripEmptyLines) {
        outputLines.push('');
      }
      if (options.sortKeys && pendingComments.length > 0) {
        sortableBlocks.push({ sortKey: '\u0000', lines: [...pendingComments, ''] });
        pendingComments = [];
      }
      continue;
    }

    if (trimmed.startsWith('#')) {
      outputLines.push(rawLine.trimEnd());
      if (options.sortKeys) {
        pendingComments.push(rawLine.trimEnd());
      }
      continue;
    }

    const eqIdx = rawLine.indexOf('=');
    if (eqIdx === -1) {
      diagnostics.push({
        line: lineNum,
        severity: 'error',
        code: 'MISSING_EQUALS',
        message: `Missing "=" assignment on line ${lineNum}.`,
      });
      outputLines.push(rawLine);
      if (options.sortKeys) {
        sortableBlocks.push({ sortKey: `\uffff_${lineNum}`, lines: [...pendingComments, rawLine] });
        pendingComments = [];
      }
      continue;
    }

    const leftRaw = rawLine.slice(0, eqIdx);
    const rightRaw = rawLine.slice(eqIdx + 1);

    let exportPrefix = '';
    let keyPart = leftRaw.trim();
    if (/^export\s+/.test(keyPart)) {
      exportPrefix = 'export ';
      keyPart = keyPart.replace(/^export\s+/, '').trim();
    }

    if (leftRaw !== `${exportPrefix}${keyPart}` || /^\s+/.test(rightRaw)) {
      if (leftRaw.trimEnd() !== leftRaw || /^\s+/.test(rightRaw)) {
        diagnostics.push({
          line: lineNum,
          severity: 'warning',
          code: 'SPACES_AROUND_EQUALS',
          key: keyPart || undefined,
          message: `Extra spaces around "=" for "${keyPart || '(empty)'}"; trimmed in output.`,
        });
      }
    }

    if (keyPart === '') {
      diagnostics.push({
        line: lineNum,
        severity: 'error',
        code: 'EMPTY_KEY',
        message: `Variable name is empty before "=" on line ${lineNum}.`,
      });
      outputLines.push(rawLine);
      continue;
    }

    totalKeys++;
    let finalKey = keyPart;

    if (!VALID_KEY_REGEX.test(keyPart)) {
      const invalidChars = Array.from(new Set(keyPart.match(/[^A-Za-z0-9_]/g) || []));
      const suggested = sanitizeKey(keyPart);
      const charDesc = invalidChars.length > 0
        ? `invalid character ${invalidChars.map(c => `"${c}"`).join(', ')}`
        : 'cannot start with a digit';

      if (options.fixInvalidKeys) {
        finalKey = suggested;
        diagnostics.push({
          line: lineNum,
          severity: 'warning',
          code: 'INVALID_KEY_CHAR',
          key: keyPart,
          message: `Key "${keyPart}" has ${charDesc}; auto-converted to "${suggested}".`,
          suggestion: suggested,
        });
      } else {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          code: 'INVALID_KEY_CHAR',
          key: keyPart,
          message: `Key "${keyPart}" has ${charDesc} — godotenv/shell will fail to load the entire .env file.`,
          suggestion: suggested,
        });
      }
    }

    if (seenKeys.has(finalKey)) {
      duplicateCount++;
      diagnostics.push({
        line: lineNum,
        severity: 'warning',
        code: 'DUPLICATE_KEY',
        key: finalKey,
        message: `Duplicate key "${finalKey}" (first defined on line ${seenKeys.get(finalKey)}).`,
      });
    } else {
      seenKeys.set(finalKey, lineNum);
    }

    const trimmedVal = rightRaw.trim();
    let finalVal = trimmedVal;

    if (trimmedVal === '') {
      diagnostics.push({
        line: lineNum,
        severity: 'warning',
        code: 'EMPTY_VALUE',
        key: finalKey,
        message: `Key "${finalKey}" has an empty value.`,
      });
    } else {
      const quoteInfo = inspectQuotedValue(trimmedVal);
      if (quoteInfo.isQuoted) {
        if (!quoteInfo.closed) {
          diagnostics.push({
            line: lineNum,
            severity: 'error',
            code: 'UNCLOSED_QUOTE',
            key: finalKey,
            message: `Unclosed quote in value of "${finalKey}".`,
          });
        } else if (quoteInfo.trailingAfterQuote) {
          diagnostics.push({
            line: lineNum,
            severity: 'error',
            code: 'TRAILING_AFTER_QUOTE',
            key: finalKey,
            message: `Unexpected characters after closing quote in "${finalKey}": ${quoteInfo.trailingAfterQuote}`,
          });
        }
      } else {
        const specialChars = extractSpecialChars(trimmedVal);
        if (specialChars.length > 0) {
          finalVal = quoteValue(trimmedVal);
          quotedCount++;
          diagnostics.push({
            line: lineNum,
            severity: 'warning',
            code: 'UNQUOTED_SPECIAL_CHARS',
            key: finalKey,
            message: `Unquoted special chars (${specialChars.join(', ')}) in "${finalKey}"; auto-quoted in output.`,
          });
        } else if (options.quoteMode === 'all') {
          finalVal = quoteValue(trimmedVal);
          quotedCount++;
        }
      }
    }

    const formattedLine = `${exportPrefix}${finalKey}=${finalVal}`;
    outputLines.push(formattedLine);

    if (options.sortKeys) {
      sortableBlocks.push({
        sortKey: finalKey.toLowerCase(),
        lines: [...pendingComments, formattedLine],
      });
      pendingComments = [];
    }
  }

  let finalLines = outputLines;
  if (options.sortKeys) {
    if (pendingComments.length > 0) {
      sortableBlocks.push({ sortKey: '\uffff_trailing', lines: pendingComments });
    }
    sortableBlocks.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    finalLines = sortableBlocks.flatMap(b => b.lines);
  }

  const errorCount = diagnostics.filter(d => d.severity === 'error').length;
  const warningCount = diagnostics.filter(d => d.severity === 'warning').length;

  return {
    formatted: finalLines.length > 0 ? `${finalLines.join('\n')}\n` : '',
    diagnostics,
    stats: {
      totalLines: lines.length,
      totalKeys,
      errorCount,
      warningCount,
      quotedCount,
      duplicateCount,
    },
  };
}
