import { describe, expect, it } from 'vitest';
import { analyzeTable, columnKey, detectDelimiter, parseCsv, parseDate, parseNumber, toCsv } from '../src/shared/table';

describe('CSV parsing', () => {
  it('handles quotes, escaped quotes, CRLF, BOM and embedded newlines', () => {
    const rows = parseCsv('﻿nama,catatan\r\n"Budi, S.","kata ""bagus"""\r\nSiti,"baris\nkedua"\r\n');
    expect(rows).toEqual([
      ['nama', 'catatan'],
      ['Budi, S.', 'kata "bagus"'],
      ['Siti', 'baris\nkedua'],
    ]);
  });

  it('detects semicolon and tab delimiters', () => {
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';');
    expect(detectDelimiter('a\tb\n1\t2')).toBe('\t');
    expect(parseCsv('a;b\n"1;5";2')).toEqual([['a', 'b'], ['1;5', '2']]);
  });

  it('round-trips through toCsv', () => {
    const csv = toCsv(['a', 'b'], [['x,y', 1], [null, 'say "hi"']]);
    expect(parseCsv(csv)).toEqual([['a', 'b'], ['x,y', '1'], ['', 'say "hi"']]);
  });
});

describe('value parsing', () => {
  it('parses plain, English and Indonesian numbers', () => {
    expect(parseNumber('1234.5', 'plain')).toBe(1234.5);
    expect(parseNumber('1,234.5', 'plain')).toBe(1234.5);
    expect(parseNumber('1.234,5', 'id')).toBe(1234.5);
    expect(parseNumber('12,75', 'id')).toBe(12.75);
    expect(parseNumber('abc', 'plain')).toBeNull();
  });
  it('validates calendar dates in ISO and DD/MM/YYYY', () => {
    expect(parseDate('2025-02-28')).toBe('2025-02-28');
    expect(parseDate('31/12/2024')).toBe('2024-12-31');
    expect(parseDate('2025-02-30')).toBeNull();
  });
  it('builds snake_case keys', () => {
    expect(columnKey('Jumlah Penduduk (jiwa)')).toBe('jumlah_penduduk_jiwa');
    expect(columnKey('  ')).toBe('kolom');
  });
});

describe('table analysis', () => {
  it('infers types, converts values and computes stats', () => {
    const r = analyzeTable(parseCsv('Kecamatan;Tahun;Jumlah;Rasio;Tanggal\nSukamaju;2024;1.250;12,5;2024-01-31\nMekarsari;2025;980;-;31/01/2025\n;;;;\n'));
    expect(r.errors).toEqual([]);
    expect(r.columns.map((c) => c.type)).toEqual(['text', 'year', 'integer', 'decimal', 'date']);
    expect(r.rows).toEqual([
      ['Sukamaju', 2024, 1250, 12.5, '2024-01-31'],
      ['Mekarsari', 2025, 980, null, '2025-01-31'],
    ]);
    expect(r.stats.emptyRowsDropped).toBe(1);
    expect(r.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['nulls', 'locale_converted', 'empty_rows']));
    // Only columns that actually used separators are reported as converted.
    expect(r.warnings.filter((w) => w.code === 'locale_converted').map((w) => w.column)).toEqual(['Jumlah', 'Rasio']);
    expect(r.quality).toBeGreaterThan(80);
  });

  it('reports blocking errors: ragged rows, duplicate and empty headers', () => {
    const r = analyzeTable(parseCsv('a,b,b,\n1,2,3\n4,5\n'));
    const codes = r.errors.map((e) => e.code);
    expect(codes).toContain('duplicate_header');
    expect(codes).toContain('ragged_rows');
    expect(r.rows).toEqual([]);
    expect(analyzeTable(parseCsv('')).errors[0]!.code).toBe('no_header');
    expect(analyzeTable(parseCsv('a,,c\n1,2,3')).errors[0]!.code).toBe('empty_header');
  });

  it('warns about duplicates and mixed columns without blocking', () => {
    const r = analyzeTable(parseCsv('nama,nilai\nA,1\nA,1\nB,2\nC,3\nD,4\nE,lima\n'));
    expect(r.errors).toEqual([]);
    expect(r.columns[1]!.type).toBe('text');
    expect(r.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['duplicate_rows', 'mixed_types']));
  });

  it('enforces row limits', () => {
    const big = ['x', ...Array.from({ length: 5001 }, (_, i) => String(i))].join('\n');
    expect(analyzeTable(parseCsv(big)).errors.map((e) => e.code)).toContain('too_many_rows');
  });
});

describe('number locale heuristics', () => {
  it('keeps plain decimals when no comma decimals exist anywhere', () => {
    const r = analyzeTable(parseCsv('x,y\na,1.5\nb,2.25\n'));
    expect(r.rows.map((row) => row[1])).toEqual([1.5, 2.25]);
  });
  it('falls back to plain notation for a column that only parses that way', () => {
    const r = analyzeTable(parseCsv('x;y;z\na;1,5;1.75\nb;2,5;2.5\n'));
    expect(r.rows.map((row) => row[2])).toEqual([1.75, 2.5]);
  });
});

describe('dotted thousands next to plain integers', () => {
  it('reads "1.350" as 1350 when the column also has values like "1200"', () => {
    const r = analyzeTable(parseCsv('bulan,kunjungan\n2025-01,1200\n2025-02,1.350\n'));
    expect(r.columns[1]!.type).toBe('integer');
    expect(r.rows.map((x) => x[1])).toEqual([1200, 1350]);
  });
});
