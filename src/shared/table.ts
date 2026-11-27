/**
 * Tabular data processing shared by the browser (instant preview) and the API (authoritative check).
 * The Python tool `tools/datacheck.py` implements the same rules for offline use.
 *
 *  parseCsv()     RFC 4180 parser: quotes, escaped quotes, CRLF, BOM, auto-detected `,` / `;` / tab delimiter.
 *  analyzeTable() cleans cells, infers a type per column, converts values, and reports errors (blocking)
 *                 and warnings (non-blocking) together with a quality score.
 */
import { MAX_CELL_CHARS, MAX_COLUMNS, MAX_ROWS } from './constants';

export type ColumnType = 'integer' | 'decimal' | 'year' | 'date' | 'month' | 'text';
export type Cell = string | number | null;

export interface ColumnInfo {
  name: string;
  key: string;
  type: ColumnType;
  nulls: number;
  distinct: number;
  min?: number | string;
  max?: number | string;
}

export interface Issue {
  code: string;
  message: string;
  column?: string;
  rows?: number[]; // 1-based data row numbers (header excluded), first few only
  count?: number;
}

export interface TableReport {
  columns: ColumnInfo[];
  rows: Cell[][];
  errors: Issue[];
  warnings: Issue[];
  stats: { rowCount: number; columnCount: number; emptyRowsDropped: number; duplicateRows: number; nullCells: number };
  quality: number; // 0–100
}

// ---------------------------------------------------------------- CSV parsing

export function detectDelimiter(text: string): string {
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const counts = [',', ';', '\t'].map((d) => ({ d, n: countOutsideQuotes(firstLine, d) }));
  counts.sort((a, b) => b.n - a.n);
  return counts[0]!.n > 0 ? counts[0]!.d : ',';
}

function countOutsideQuotes(line: string, delimiter: string): number {
  let inQuotes = false;
  let n = 0;
  for (const ch of line) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === delimiter && !inQuotes) n++;
  }
  return n;
}

export function parseCsv(input: string, delimiter?: string): string[][] {
  const text = input.replace(/^﻿/, '');
  const d = delimiter ?? detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"' && field === '') inQuotes = true;
    else if (ch === d) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Serialises cells to CSV (comma, quoted when needed). */
export function toCsv(header: string[], rows: Cell[][]): string {
  const esc = (v: Cell) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------- values

const NULL_TOKENS = new Set(['', '-', '--', 'na', 'n/a', 'null', 'nan', 'tidak ada data']);
export const isNullToken = (s: string) => NULL_TOKENS.has(s.trim().toLowerCase());

/** Parses a number written in plain (1234.5), Indonesian (1.234,5) or English (1,234.5) notation. */
export function parseNumber(raw: string, locale: 'plain' | 'id'): number | null {
  const s = raw.replace(/\s/g, '');
  if (locale === 'id') {
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || /^-?\d+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
    return null;
  }
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  return null;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const ISO_MONTH = /^(\d{4})-(\d{2})$/;

export function parseDate(s: string): string | null {
  let y: number, m: number, d: number;
  let match = ISO_DATE.exec(s);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = DMY_DATE.exec(s))) [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

export function parseMonth(s: string): string | null {
  const match = ISO_MONTH.exec(s);
  if (!match) return null;
  const m = Number(match[2]);
  return m >= 1 && m <= 12 ? s : null;
}

/** snake_case ASCII key for a column header ("Jumlah Penduduk (jiwa)" → "jumlah_penduduk_jiwa"). */
export function columnKey(name: string): string {
  const key = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return key || 'kolom';
}

// ---------------------------------------------------------------- analysis

const COMMA_DECIMAL = /^-?\d{1,3}(\.\d{3})*,\d+$|^-?\d+,\d+$/;

/** True when any cell uses a comma decimal — then dotted groups (1.250) are read as thousands everywhere. */
export function tablePrefersIndonesian(cells: string[]): boolean {
  return cells.some((c) => COMMA_DECIMAL.test(c.replace(/\s/g, '')) && !/^-?\d{1,3}(,\d{3})+$/.test(c.replace(/\s/g, '')));
}

/**
 * "1200" next to "1.350" in one column: the dotted value is a thousands separator, not a decimal point.
 * True when every dotted value has 3-digit groups and some other value is a plain number ≥ 1000.
 */
export function looksLikeDottedThousands(values: string[]): boolean {
  const compact = values.map((v) => v.replace(/\s/g, ''));
  const dotted = compact.filter((v) => v.includes('.'));
  return dotted.length > 0 && dotted.every((v) => /^-?\d{1,3}(\.\d{3})+$/.test(v)) && compact.some((v) => /^-?\d{4,}$/.test(v));
}

function inferColumn(name: string, cells: string[], preferId: boolean): { type: ColumnType; locale: 'plain' | 'id'; mixedRatio: number } {
  const values = cells.filter((c) => !isNullToken(c)).map((c) => c.trim());
  if (!values.length) return { type: 'text', locale: 'plain', mixedRatio: 0 };
  const all = (fn: (v: string) => unknown) => values.every((v) => fn(v) !== null);
  if (all(parseDate)) return { type: 'date', locale: 'plain', mixedRatio: 0 };
  if (all(parseMonth)) return { type: 'month', locale: 'plain', mixedRatio: 0 };
  const order: ('plain' | 'id')[] = preferId || tablePrefersIndonesian(values) || looksLikeDottedThousands(values) ? ['id', 'plain'] : ['plain', 'id'];
  let best = 0;
  for (const locale of order) {
    const parsed = values.map((v) => parseNumber(v, locale)).filter((n): n is number => n !== null);
    if (parsed.length === values.length) {
      const ints = parsed.every((n) => Number.isInteger(n));
      const looksYear = /tahun|year/i.test(name) && ints && parsed.every((n) => n >= 1900 && n <= 2100);
      return { type: looksYear ? 'year' : ints ? 'integer' : 'decimal', locale, mixedRatio: 0 };
    }
    best = Math.max(best, parsed.length / values.length);
  }
  return { type: 'text', locale: 'plain', mixedRatio: best };
}

function convert(cell: string, type: ColumnType, locale: 'plain' | 'id'): Cell {
  if (isNullToken(cell)) return null;
  const v = cell.trim();
  switch (type) {
    case 'integer':
    case 'decimal':
    case 'year':
      return parseNumber(v, locale);
    case 'date':
      return parseDate(v);
    case 'month':
      return parseMonth(v);
    default:
      return v.replace(/\s+/g, ' ');
  }
}

export function analyzeTable(grid: string[][]): TableReport {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const empty: TableReport = { columns: [], rows: [], errors, warnings, stats: { rowCount: 0, columnCount: 0, emptyRowsDropped: 0, duplicateRows: 0, nullCells: 0 }, quality: 0 };

  const header = (grid[0] ?? []).map((h) => h.trim().replace(/\s+/g, ' '));
  if (!header.length || header.every((h) => h === '')) {
    errors.push({ code: 'no_header', message: 'Berkas kosong atau baris judul kolom tidak ditemukan.' });
    return empty;
  }
  // Trailing empty header cells (common in spreadsheets) are dropped.
  while (header.length && header[header.length - 1] === '') header.pop();
  if (header.length > MAX_COLUMNS) errors.push({ code: 'too_many_columns', message: `Maksimal ${MAX_COLUMNS} kolom (berkas berisi ${header.length}).` });
  header.forEach((h, i) => {
    if (!h) errors.push({ code: 'empty_header', message: `Judul kolom ke-${i + 1} kosong.` });
  });
  const keys = header.map(columnKey);
  const seen = new Map<string, number>();
  keys.forEach((k, i) => {
    if (seen.has(k)) errors.push({ code: 'duplicate_header', message: `Judul kolom "${header[i]}" sama dengan kolom ke-${seen.get(k)! + 1}.`, column: header[i] });
    else seen.set(k, i);
  });

  let emptyRowsDropped = 0;
  const body: string[][] = [];
  const ragged: number[] = [];
  const longCells: number[] = [];
  grid.slice(1).forEach((raw, index) => {
    const rowNo = index + 1;
    // Allow trailing empty cells beyond the header width.
    const row = raw.length > header.length && raw.slice(header.length).every((c) => c.trim() === '') ? raw.slice(0, header.length) : raw;
    if (row.every((c) => c.trim() === '')) {
      emptyRowsDropped++;
      return;
    }
    if (row.length !== header.length) ragged.push(rowNo);
    if (row.some((c) => c.length > MAX_CELL_CHARS)) longCells.push(rowNo);
    body.push(row);
  });
  if (ragged.length) errors.push({ code: 'ragged_rows', message: `${ragged.length} baris memiliki jumlah kolom berbeda dari judul (${header.length}).`, rows: ragged.slice(0, 10), count: ragged.length });
  if (longCells.length) errors.push({ code: 'cell_too_long', message: `${longCells.length} baris berisi sel lebih dari ${MAX_CELL_CHARS} karakter.`, rows: longCells.slice(0, 10), count: longCells.length });
  if (body.length > MAX_ROWS) errors.push({ code: 'too_many_rows', message: `Maksimal ${MAX_ROWS} baris data (berkas berisi ${body.length}).` });
  if (!body.length) errors.push({ code: 'no_rows', message: 'Tidak ada baris data di bawah judul kolom.' });
  if (emptyRowsDropped) warnings.push({ code: 'empty_rows', message: `${emptyRowsDropped} baris kosong diabaikan.`, count: emptyRowsDropped });
  if (errors.length) return { ...empty, stats: { ...empty.stats, rowCount: body.length, columnCount: header.length, emptyRowsDropped } };

  const preferId = tablePrefersIndonesian(body.flat());
  const inferred = header.map((name, c) => inferColumn(name, body.map((r) => r[c] ?? ''), preferId));
  const rows: Cell[][] = body.map((r) => r.map((cell, c) => convert(cell, inferred[c]!.type, inferred[c]!.locale)));

  let nullCells = 0;
  const columns: ColumnInfo[] = header.map((name, c) => {
    const values = rows.map((r) => r[c] ?? null);
    const nonNull = values.filter((v) => v !== null) as (string | number)[];
    nullCells += values.length - nonNull.length;
    const info: ColumnInfo = { name, key: keys[c]!, type: inferred[c]!.type, nulls: values.length - nonNull.length, distinct: new Set(nonNull.map(String)).size };
    if (nonNull.length && info.type !== 'text') {
      const sorted = [...nonNull].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      info.min = sorted[0];
      info.max = sorted[sorted.length - 1];
    }
    if (inferred[c]!.mixedRatio >= 0.8) {
      warnings.push({ code: 'mixed_types', message: `Kolom "${name}" sebagian besar angka tetapi berisi teks; diperlakukan sebagai teks.`, column: name });
    }
    if (info.nulls) warnings.push({ code: 'nulls', message: `Kolom "${name}" memiliki ${info.nulls} sel kosong.`, column: name, count: info.nulls });
    if (inferred[c]!.locale === 'id' && info.type !== 'text' && body.some((r) => /[.,]/.test(r[c] ?? ''))) {
      warnings.push({ code: 'locale_converted', message: `Angka pada kolom "${name}" ditulis dengan format Indonesia (1.234,5) dan sudah dikonversi.`, column: name });
    }
    return info;
  });

  const signatures = new Set<string>();
  const dupRows: number[] = [];
  rows.forEach((r, i) => {
    const sig = JSON.stringify(r);
    if (signatures.has(sig)) dupRows.push(i + 1);
    signatures.add(sig);
  });
  if (dupRows.length) warnings.push({ code: 'duplicate_rows', message: `${dupRows.length} baris duplikat persis.`, rows: dupRows.slice(0, 10), count: dupRows.length });

  const totalCells = rows.length * header.length || 1;
  const quality = Math.max(
    0,
    Math.round(100 - (nullCells / totalCells) * 100 * 0.6 - (dupRows.length / (rows.length || 1)) * 100 * 0.3 - warnings.filter((w) => w.code === 'mixed_types').length * 5),
  );

  return {
    columns,
    rows,
    errors,
    warnings,
    stats: { rowCount: rows.length, columnCount: header.length, emptyRowsDropped, duplicateRows: dupRows.length, nullCells },
    quality,
  };
}
