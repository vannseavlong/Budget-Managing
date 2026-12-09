/**
 * Bank CSV import: everything that runs on the user's file, in the browser.
 * The raw file never leaves the browser; only the parsed expense rows the
 * user picks are sent to `POST /api/v1/transactions/import`
 * (contract: docs/BACKEND_REBUILD_PLAN.md §7).
 *
 * Pure functions, no React, so each step can be tested on its own:
 * file checks → parse (papaparse, delimiter auto-detected) → header detect →
 * column mapping (saved per header in localStorage) → row normalising
 * (dates, amounts) → category suggestions and duplicate flags.
 */

import Papa from 'papaparse';

/** Files bigger than this are refused before they are read. */
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
/** Data rows a file may have (keeps the preview table usable). */
export const MAX_FILE_ROWS = 2000;
/** Rows one import request may carry (server limit). */
export const MAX_IMPORT_ROWS = 500;
/** Server limit on a transaction name. */
export const MAX_NAME_LENGTH = 200;
/** Server limit on an amount. */
export const MAX_AMOUNT = 1e9;
/** Columns a file may have (each one becomes a select option). */
export const MAX_COLUMNS = 50;
/** Rows looked at when searching for the header row. */
const HEADER_SCAN_ROWS = 20;

const ACCEPTED_EXTENSIONS = ['.csv', '.tsv'];

export type DateFormat = 'ymd' | 'dmy' | 'mdy';
export type AmountMode = 'signed' | 'debit-credit';

/** Which column holds what; a column is an index into the row, -1 for none. */
export interface ColumnMapping {
  date: number;
  description: number;
  amountMode: AmountMode;
  /** Signed amount column (amountMode 'signed'). */
  amount: number;
  /** Money out column (amountMode 'debit-credit'). */
  debit: number;
  /** Money in column (amountMode 'debit-credit'). */
  credit: number;
  /** Signed mode only: the bank shows expenses as positive numbers. */
  expensesPositive: boolean;
  /** How to read numeric dates like 03/04/2026 (ISO is always read). */
  dateFormat: DateFormat;
  /** `1.234,56` instead of `1,234.56`. */
  decimalComma: boolean;
}

export interface ParsedFile {
  /** Header cells (`Column 1`… when the file has no header row). */
  header: string[];
  /** Whether `header` came from the file. */
  hasHeader: boolean;
  /** Data rows below the header, each padded to the header's width. */
  rows: string[][];
  /** 1-based line number in the file of each data row. */
  lineNumbers: number[];
}

export type RowKind = 'expense' | 'income' | 'error';

/** One data row after mapping, as the preview shows it. */
export interface ImportRow {
  /** Position among the file's data rows (stable id). */
  id: number;
  /** 1-based line number in the file. */
  line: number;
  kind: RowKind;
  /** `YYYY-MM-DD`, null when the date didn't parse. */
  date: string | null;
  /** Trimmed, at most MAX_NAME_LENGTH chars. */
  description: string;
  /** Positive amount (money out for an expense, in for income); null when it didn't parse. */
  amount: number | null;
  /** Why an `error` row can't be imported. */
  error?: string;
}

// ---------------------------------------------------------------- file ----

/** A user-facing reason to refuse the file, or null when it can be read. */
export function checkFile(file: { name: string; size: number }): string | null {
  const name = file.name.toLowerCase();
  if (!ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return 'Choose a .csv or .tsv file exported from your bank.';
  }
  if (file.size === 0) return 'This file is empty.';
  if (file.size > MAX_FILE_BYTES) {
    return 'This file is larger than 2 MB. Export a shorter date range and try again.';
  }
  return null;
}

/** Reads a File as text (FileReader: works where `Blob.text` doesn't). */
export function readFileText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () =>
      reject(reader.error ?? new Error('Could not read the file'));
    reader.readAsText(file);
  });
}

// --------------------------------------------------------------- parse ----

const LETTER = /\p{L}/u;

/** A header-ish cell: has a letter and isn't a date like `02-Jan-2026`. */
function isTextCell(cell: string): boolean {
  const value = cell.trim();
  return LETTER.test(value) && parseDate(value, 'dmy') === null;
}

const hasDateCell = (cells: string[]) =>
  cells.some(
    (c) => parseDate(c, 'dmy') !== null || parseDate(c, 'mdy') !== null
  );

/**
 * Index of the header row among the opening rows: of the rows with at least
 * two filled cells, most of them text and none a date, the widest one (the
 * first of equally wide ones). Preamble lines (`Account name,My Checking`,
 * `Statement date,09/12/2026`) are narrower than the table's header, and
 * data rows usually have a date or a blank cell. -1 when there is none.
 */
export function detectHeaderRow(rows: string[][]): number {
  const limit = Math.min(rows.length, HEADER_SCAN_ROWS);
  let header = -1;
  let headerWidth = 0;
  for (let i = 0; i < limit; i++) {
    const filled = rows[i].filter((c) => c.trim() !== '');
    if (filled.length < 2 || filled.length <= headerWidth) continue;
    if (hasDateCell(filled)) continue;
    const text = filled.filter(isTextCell).length;
    if (text * 2 > filled.length) {
      header = i;
      headerWidth = filled.length;
    }
  }
  return header;
}

export class CsvImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CsvImportError';
  }
}

/**
 * Parses CSV/TSV text (delimiter auto-detected) into a header and data rows.
 * Throws a CsvImportError with a user-facing message when the text isn't a
 * usable table.
 */
export function parseCsv(text: string): ParsedFile {
  if (text.includes('\u0000')) {
    throw new CsvImportError("This doesn't look like a text CSV file.");
  }
  const clean = text.replace(/^﻿/, '');
  const result = Papa.parse<string[]>(clean, {
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
    // Header search + data rows + one more to tell "too many" apart.
    preview: MAX_FILE_ROWS + HEADER_SCAN_ROWS + 1,
  });
  const all = result.data.filter(Array.isArray);
  if (all.length === 0) throw new CsvImportError('This file has no rows.');

  const headerIndex = detectHeaderRow(all);
  const dataStart = headerIndex + 1;
  const dataRows = all.slice(dataStart);
  if (dataRows.length === 0) {
    throw new CsvImportError('This file has a header but no transactions.');
  }
  if (dataRows.length > MAX_FILE_ROWS) {
    throw new CsvImportError(
      `This file has more than ${MAX_FILE_ROWS.toLocaleString('en-US')} rows. Export a shorter date range and try again.`
    );
  }

  const width = dataRows.reduce(
    (max, r) => Math.max(max, r.length),
    headerIndex >= 0 ? all[headerIndex].length : 0
  );
  if (width > MAX_COLUMNS) {
    throw new CsvImportError(
      `This file has more than ${MAX_COLUMNS} columns. Check it is a bank statement export.`
    );
  }
  if (width < 2) {
    throw new CsvImportError(
      'Only one column was found. Check the file is a CSV or TSV export.'
    );
  }
  const pad = (row: string[]) =>
    Array.from({ length: width }, (_, i) => String(row[i] ?? '').trim());

  // Row positions in the parsed output, 1-based (blank lines and quoted
  // line breaks aren't counted, so this is close to, not exactly, the line).
  const header =
    headerIndex >= 0
      ? pad(all[headerIndex]).map((h, i) => h || `Column ${i + 1}`)
      : Array.from({ length: width }, (_, i) => `Column ${i + 1}`);

  return {
    header,
    hasHeader: headerIndex >= 0,
    rows: dataRows.map(pad),
    lineNumbers: dataRows.map((_, i) => dataStart + i + 1),
  };
}

// ------------------------------------------------------------- mapping ----

/** Longest header key stored (keeps localStorage keys small). */
const MAX_HEADER_KEY = 500;

/**
 * Header row → stable key: cells trimmed, lowercased, whitespace collapsed,
 * capped at MAX_HEADER_KEY chars.
 */
export function headerKey(header: string[]): string {
  return header
    .map((h) => h.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' '))
    .join('|')
    .slice(0, MAX_HEADER_KEY);
}

const MAPPING_PREFIX = 'csv-import-mapping:';

function columnHas(header: string[], patterns: RegExp[]): number {
  for (const pattern of patterns) {
    const i = header.findIndex((h) => pattern.test(h.toLowerCase()));
    if (i >= 0) return i;
  }
  return -1;
}

/** A first guess from the header's words; the user can change every field. */
export function guessMapping(header: string[]): ColumnMapping {
  const date = columnHas(header, [/^date$/, /date/, /posted/, /^when$/]);
  const description = columnHas(header, [
    /description/,
    /details?/,
    /payee/,
    /merchant/,
    /narrative/,
    /memo/,
    /name/,
    /reference/,
  ]);
  const amount = columnHas(header, [/^amount$/, /amount/, /value/, /sum/]);
  const debit = columnHas(header, [
    /debit/,
    /withdraw/,
    /money out/,
    /paid out/,
    /spent/,
    /^out$/,
  ]);
  const credit = columnHas(header, [
    /credit/,
    /deposit/,
    /money in/,
    /paid in/,
    /received/,
    /^in$/,
  ]);
  const amountMode: AmountMode =
    amount < 0 && debit >= 0 && credit >= 0 ? 'debit-credit' : 'signed';
  return {
    date,
    description,
    amountMode,
    amount,
    debit,
    credit,
    expensesPositive: false,
    dateFormat: 'dmy',
    decimalComma: false,
  };
}

/** Whether the mapping names every column an import needs. */
export function isMappingComplete(m: ColumnMapping): boolean {
  const columns =
    m.amountMode === 'signed'
      ? [m.date, m.description, m.amount]
      : [m.date, m.description, m.debit, m.credit];
  return (
    columns.every((c) => c >= 0) && new Set(columns).size === columns.length
  );
}

const DATE_FORMATS: readonly DateFormat[] = ['ymd', 'dmy', 'mdy'];

/** A stored mapping, checked field by field (localStorage is untrusted). */
function asMapping(value: unknown, width: number): ColumnMapping | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const col = (x: unknown) =>
    typeof x === 'number' && Number.isInteger(x) && x >= -1 && x < width
      ? x
      : null;
  const date = col(v.date);
  const description = col(v.description);
  const amount = col(v.amount);
  const debit = col(v.debit);
  const credit = col(v.credit);
  if (
    date === null ||
    description === null ||
    amount === null ||
    debit === null ||
    credit === null ||
    (v.amountMode !== 'signed' && v.amountMode !== 'debit-credit') ||
    typeof v.expensesPositive !== 'boolean' ||
    typeof v.decimalComma !== 'boolean' ||
    !DATE_FORMATS.includes(v.dateFormat as DateFormat)
  ) {
    return null;
  }
  return {
    date,
    description,
    amountMode: v.amountMode,
    amount,
    debit,
    credit,
    expensesPositive: v.expensesPositive,
    dateFormat: v.dateFormat as DateFormat,
    decimalComma: v.decimalComma,
  };
}

/** The mapping saved for this header row, if any. */
export function loadMapping(
  header: string[],
  storage: Pick<Storage, 'getItem'> | null = safeStorage()
): ColumnMapping | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(MAPPING_PREFIX + headerKey(header));
    if (!raw) return null;
    return asMapping(JSON.parse(raw), header.length);
  } catch {
    return null;
  }
}

/** Saves the mapping for this header row (best effort). */
export function saveMapping(
  header: string[],
  mapping: ColumnMapping,
  storage: Pick<Storage, 'setItem'> | null = safeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(
      MAPPING_PREFIX + headerKey(header),
      JSON.stringify(mapping)
    );
  } catch {
    // Quota or privacy mode: the mapping just isn't remembered.
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

// --------------------------------------------------------------- dates ----

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function isoDay(y: number, m: number, d: number): string | null {
  if (y < 1000 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${y}-${pad(m)}-${pad(d)}`;
}

const fullYear = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));

/**
 * `YYYY-MM-DD` from a bank date, or null. Always reads ISO (`2026-03-04`,
 * with an optional time) and `DD-Mon-YYYY` (`04-Mar-2026`, `4 March 2026`);
 * numeric `03/04/2026` (or with `-`/`.`) is read as `format` says. Two-digit
 * years are 20xx.
 */
export function parseDate(value: string, format: DateFormat): string | null {
  const v = value.trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/.exec(v);
  if (m) return isoDay(Number(m[1]), Number(m[2]), Number(m[3]));

  m = /^(\d{1,2})[-\s/.]([A-Za-z]{3,9})\.?[-\s/.,]+(\d{4}|\d{2})$/.exec(v);
  if (m) {
    const name = m[2].toLowerCase();
    const month = MONTHS[name] ?? MONTHS[name.slice(0, 3)];
    if (!month) return null;
    // Full names must really be the month (`Mayday` isn't May).
    if (name.length > 4 && !monthFullName(month).startsWith(name)) return null;
    return isoDay(fullYear(m[3]), month, Number(m[1]));
  }

  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:\s.*)?$/.exec(v);
  if (m) {
    const [a, b, y] = [Number(m[1]), Number(m[2]), fullYear(m[3])];
    if (format === 'mdy') return isoDay(y, a, b);
    if (format === 'dmy') return isoDay(y, b, a);
    return null;
  }
  return null;
}

function monthFullName(month: number): string {
  return new Date(Date.UTC(2000, month - 1, 1))
    .toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })
    .toLowerCase();
}

/**
 * How to read the file's numeric dates: the first one with a part over 12
 * decides. `ambiguous` when none does (the user should check the choice),
 * `numeric` false when the column has no numeric dates at all.
 */
export function detectDateFormat(values: string[]): {
  format: DateFormat;
  ambiguous: boolean;
  numeric: boolean;
} {
  let numeric = false;
  for (const value of values) {
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:\s.*)?$/.exec(
      value.trim()
    );
    if (!m) continue;
    numeric = true;
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a > 12 && b <= 12) return { format: 'dmy', ambiguous: false, numeric };
    if (b > 12 && a <= 12) return { format: 'mdy', ambiguous: false, numeric };
  }
  return { format: 'dmy', ambiguous: numeric, numeric };
}

/** Whether a day is one the server accepts: 1970-01-01 to a year from now. */
export function isImportableDay(day: string, now: Date = new Date()): boolean {
  if (day < '1970-01-01') return false;
  const limit = new Date(now);
  limit.setFullYear(limit.getFullYear() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  const max = `${limit.getFullYear()}-${pad(limit.getMonth() + 1)}-${pad(limit.getDate())}`;
  return day <= max;
}

// ------------------------------------------------------------- amounts ----

/**
 * A signed number from a bank amount, or null. Handles currency symbols and
 * codes (`$`, `€`, `USD`), thousands separators (`,` `.` space `'`),
 * parentheses or a leading/trailing minus for negatives, and a decimal comma
 * when `decimalComma` is set. Empty → null.
 */
export function parseAmountCell(
  value: string,
  decimalComma: boolean
): number | null {
  let v = value.trim();
  if (!v) return null;
  let negative = false;
  // `12.50 DR` is money out, `12.50 CR` money in.
  let signs = 0;
  const drCr = /(DR|CR)\.?$/i.exec(v);
  const drCrPrefix = /^(DR|CR)\.?(?=[\s\d$€£¥])/i.exec(v);
  if (drCr && drCr.index > 0 && /[\d\s.,]/.test(v[drCr.index - 1])) {
    signs++;
    negative = drCr[1].toUpperCase() === 'DR';
    v = v.slice(0, drCr.index).trim();
  } else if (drCrPrefix) {
    signs++;
    negative = drCrPrefix[1].toUpperCase() === 'DR';
    v = v.slice(drCrPrefix[0].length).trim();
  }
  if (/^\(.*\)$/.test(v)) {
    if (signs > 0) return null;
    signs++;
    negative = true;
    v = v.slice(1, -1).trim();
  }
  // Unicode minus and dashes count as a minus sign.
  v = v.replace(/[−‒–—]/g, '-');
  if (v.startsWith('-') || v.endsWith('-')) {
    if (signs > 0) return null;
    signs++;
    negative = !negative;
    v = v.replace(/^-|-$/g, '').trim();
  } else if (v.startsWith('+')) {
    if (signs > 0) return null;
    signs++;
    v = v.slice(1).trim();
  }
  // Currency symbols / codes around the number, then a sign inside them
  // (`$-12.50`, `-$12.50`, `USD 12`).
  v = v.replace(/^[^\d\-+.,]+|[^\d\-.,]+$/g, '');
  if (v.startsWith('-')) {
    if (signs > 0) return null;
    negative = !negative;
    v = v.slice(1);
  }
  // A second sign (`--5`, `(-5)`) is not a number we trust.
  if (/[-+]/.test(v)) return null;
  // Thousands separators: spaces (incl. no-break), apostrophes.
  v = v.replace(/[\s  ']/g, '');
  if (decimalComma) {
    v = v.replace(/\./g, '').replace(',', '.');
  } else {
    v = v.replace(/,/g, '');
  }
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(v)) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

/**
 * Guess for the decimal-comma option: true when the amounts look like
 * `1.234,56` / `12,50` rather than `1,234.56` / `12.50`.
 */
export function guessDecimalComma(values: string[]): boolean {
  let comma = 0;
  let dot = 0;
  for (const value of values) {
    const v = value.replace(/[^\d.,]/g, '');
    if (/,\d{1,2}$/.test(v)) comma++;
    else if (/\.\d{1,2}$/.test(v)) dot++;
  }
  return comma > dot;
}

// ---------------------------------------------------------------- rows ----

const cents = (n: number) => Math.round(n * 100);

/** Turns each data row into an expense, an income row or an error. */
export function buildRows(
  file: ParsedFile,
  mapping: ColumnMapping,
  now: Date = new Date()
): ImportRow[] {
  return file.rows.map((cells, id) => {
    const line = file.lineNumbers[id] ?? id + 1;
    const description = (cells[mapping.description] ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, MAX_NAME_LENGTH)
      // Don't leave half of an emoji (a lone high surrogate) at the cut.
      .replace(/[\uD800-\uDBFF]$/, '')
      .trim();
    const rawDate = cells[mapping.date] ?? '';
    const date = parseDate(rawDate, mapping.dateFormat);
    const base = { id, line, description, date };
    const fail = (error: string, amount: number | null = null): ImportRow => ({
      ...base,
      kind: 'error',
      amount,
      error,
    });

    let signed: number | null;
    if (mapping.amountMode === 'signed') {
      const raw = cells[mapping.amount] ?? '';
      const n = parseAmountCell(raw, mapping.decimalComma);
      if (n === null) {
        return fail(raw.trim() ? 'Amount not recognised' : 'No amount');
      }
      // Expenses become negative, whatever the bank's convention.
      signed = mapping.expensesPositive ? -n : n;
    } else {
      const rawOut = cells[mapping.debit] ?? '';
      const rawIn = cells[mapping.credit] ?? '';
      const out = parseAmountCell(rawOut, mapping.decimalComma);
      const inn = parseAmountCell(rawIn, mapping.decimalComma);
      if (rawOut.trim() && out === null) return fail('Amount not recognised');
      if (rawIn.trim() && inn === null) return fail('Amount not recognised');
      if (out !== null && out !== 0) signed = -Math.abs(out);
      else if (inn !== null && inn !== 0) signed = Math.abs(inn);
      else signed = out ?? inn;
      if (signed === null) return fail('No amount');
    }

    const amount = cents(Math.abs(signed)) / 100;
    if (!date) {
      return fail(rawDate.trim() ? 'Date not recognised' : 'No date', amount);
    }
    if (!isImportableDay(date, now)) return fail('Date out of range', amount);
    if (signed > 0) return { ...base, kind: 'income', amount };
    if (amount < 0.01) return fail('Amount is zero', amount);
    if (amount > MAX_AMOUNT) return fail('Amount too large', amount);
    if (!description) return fail('No description', amount);
    return { ...base, kind: 'expense', amount };
  });
}

// ---------------------------------------------- suggestions & duplicates ----

/** Same normalising as the server's dedupe: NFC, lowercase, trim, collapse spaces. */
export function normaliseName(name: string): string {
  return name.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');
}

/** `day|cents|name`: the server's `source_id` input, unhashed. */
export function dedupeKey(day: string, amount: number, name: string): string {
  return `${day}|${cents(amount)}|${normaliseName(name)}`;
}

/** Existing transaction fields the suggestions and duplicate checks use. */
export interface KnownTransaction {
  name: string;
  amount: number;
  category_id: string;
  /** ISO timestamp. */
  date: string;
}

/** Local calendar day of an ISO timestamp (how the Tracker shows it). */
export function localDay(iso: string): string | null {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Normalised name → category of the newest transaction with that name.
 * Only categories in `validIds` count (a deleted category isn't suggested).
 */
export function categorySuggestions(
  known: KnownTransaction[],
  validIds: Set<string>
): Map<string, string> {
  const newestFirst = [...known].sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : 0
  );
  const byName = new Map<string, string>();
  for (const t of newestFirst) {
    if (!validIds.has(t.category_id)) continue;
    const key = normaliseName(t.name);
    if (key && !byName.has(key)) byName.set(key, t.category_id);
  }
  return byName;
}

export type DuplicateReason = 'existing' | 'in_file';

/**
 * Expense rows that look like duplicates: same day, amount in cents and
 * normalised name as an existing transaction, or as an earlier row of the
 * file. The server dedupes again on import; its answer is authoritative.
 */
export function flagDuplicates(
  rows: ImportRow[],
  known: KnownTransaction[]
): Map<number, DuplicateReason> {
  const existing = new Set<string>();
  for (const t of known) {
    // Local day (how the Tracker shows it) and, only for rows stored at
    // noon UTC (imports), the UTC day: they differ at UTC+12 and beyond.
    const day = localDay(t.date);
    if (day) existing.add(dedupeKey(day, t.amount, t.name));
    const utc = /^(\d{4}-\d{2}-\d{2})T12:00:00(?:\.0+)?Z$/.exec(t.date)?.[1];
    if (utc && utc !== day) existing.add(dedupeKey(utc, t.amount, t.name));
  }
  const seen = new Set<string>();
  const flags = new Map<number, DuplicateReason>();
  for (const row of rows) {
    if (row.kind !== 'expense' || !row.date || row.amount === null) continue;
    const key = dedupeKey(row.date, row.amount, row.description);
    if (existing.has(key)) flags.set(row.id, 'existing');
    else if (seen.has(key)) flags.set(row.id, 'in_file');
    seen.add(key);
  }
  return flags;
}

/** First and last day among the expense rows, or null when there are none. */
export function dayRange(
  rows: ImportRow[]
): { from: string; to: string } | null {
  let from: string | null = null;
  let to: string | null = null;
  for (const row of rows) {
    if (row.kind !== 'expense' || !row.date) continue;
    if (!from || row.date < from) from = row.date;
    if (!to || row.date > to) to = row.date;
  }
  return from && to ? { from, to } : null;
}

// ------------------------------------------------------------- preview ----

export interface PreviewState {
  duplicates: Map<number, DuplicateReason>;
  /** Row id → checked. Duplicates and non-expense rows start unchecked. */
  selected: Record<number, boolean>;
  /** Row id → suggested category id (only rows with a suggestion). */
  categoryOf: Record<number, string>;
}

/** Duplicate flags, the starting selection and category suggestions. */
export function preparePreview(
  rows: ImportRow[],
  known: KnownTransaction[],
  validCategoryIds: Set<string>
): PreviewState {
  const duplicates = flagDuplicates(rows, known);
  const suggestions = categorySuggestions(known, validCategoryIds);
  const selected: Record<number, boolean> = {};
  const categoryOf: Record<number, string> = {};
  for (const row of rows) {
    if (row.kind !== 'expense') continue;
    selected[row.id] = !duplicates.has(row.id);
    const suggestion = suggestions.get(normaliseName(row.description));
    if (suggestion) categoryOf[row.id] = suggestion;
  }
  return { duplicates, selected, categoryOf };
}

/** Request row: only these fields are sent. */
export interface ImportBodyRow {
  date: string;
  name: string;
  amount: number;
  category_id: string;
}

/**
 * The request rows for the checked expense rows, plus the row id of each
 * (`ids[i]` is the preview row of `rows[i]`, to map a 400's `index` back).
 * Rows without a category are left out; `missingCategory` counts them.
 */
export function buildImportBody(
  rows: ImportRow[],
  selected: Record<number, boolean>,
  categoryOf: Record<number, string>
): { rows: ImportBodyRow[]; ids: number[]; missingCategory: number } {
  const out: ImportBodyRow[] = [];
  const ids: number[] = [];
  let missingCategory = 0;
  for (const row of rows) {
    if (row.kind !== 'expense' || !selected[row.id]) continue;
    if (!row.date || row.amount === null) continue;
    const category_id = categoryOf[row.id];
    if (!category_id) {
      missingCategory++;
      continue;
    }
    out.push({
      date: row.date,
      name: row.description,
      amount: row.amount,
      category_id,
    });
    ids.push(row.id);
  }
  return { rows: out, ids, missingCategory };
}

/**
 * A 400's `errors` mapped back onto preview rows by `index`; errors with no
 * (or an unknown) index come back as `general` messages.
 */
export function mapRowErrors(
  errors: { index: number | null; field: string; message: string }[],
  ids: number[]
): { byRow: Record<number, string>; general: string[] } {
  const byRow: Record<number, string> = {};
  const general: string[] = [];
  for (const e of errors) {
    const id = e.index !== null ? ids[e.index] : undefined;
    if (id === undefined) {
      if (!general.includes(e.message)) general.push(e.message);
      continue;
    }
    if (!byRow[id]) byRow[id] = e.message;
  }
  return { byRow, general };
}
