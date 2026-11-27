import type { Context } from 'hono';
import { CHUNK_ROWS } from '../../shared/constants';
import type { Cell, TableReport } from '../../shared/table';
import type { AppEnv, SessionUser } from '../context';
import { nowSql } from '../db/migrations';
import type { Db } from '../db/types';
import { HttpError } from '../http';

export function slugify(text: string): string {
  return (
    text
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 180) || 'dataset'
  );
}

/** Returns a slug not used by another row of `table` (appends -2, -3, …). */
export async function uniqueSlug(db: Db, table: 'datasets' | 'topics' | 'organizations', base: string, exceptId?: number): Promise<string> {
  let slug = slugify(base);
  for (let n = 2; ; n++) {
    const row = await db.prepare(`SELECT id FROM ${table} WHERE slug = ?`).bind(slug).first<{ id: number }>();
    if (!row || Number(row.id) === exceptId) return slug;
    slug = `${slugify(base)}-${n}`;
  }
}

/** Metadata completeness (0–100): the walidata sees this score before approving. */
export function metadataCompleteness(d: Record<string, unknown>): { score: number; missing: string[] } {
  const fields: [string, string][] = [
    ['title', 'Judul'], ['description', 'Deskripsi'], ['topic_id', 'Topik'], ['organization_id', 'Produsen'], ['keywords', 'Kata kunci'],
    ['license', 'Lisensi'], ['frequency', 'Frekuensi'], ['temporal_start', 'Cakupan waktu'], ['spatial_coverage', 'Cakupan wilayah'],
    ['unit', 'Satuan'], ['source', 'Sumber'], ['methodology', 'Metodologi'],
  ];
  const missing = fields.filter(([k]) => d[k] === null || d[k] === undefined || String(d[k]).trim() === '').map(([, label]) => label);
  return { score: Math.round(((fields.length - missing.length) / fields.length) * 100), missing };
}

/** Producers may only touch datasets of their own organization; walidata and admin may touch all. */
export function assertCanManage(user: SessionUser & { organization_id?: number | null }, dataset: { organization_id: number }) {
  if (user.role === 'produsen' && Number(user.organization_id) !== Number(dataset.organization_id)) {
    throw new HttpError(403, 'Dataset ini milik produsen data lain.');
  }
}

export async function userOrganization(c: Context<AppEnv>): Promise<number | null> {
  const row = await c.get('bindings').db.prepare('SELECT organization_id FROM users WHERE id = ?').bind(c.get('user').id).first<{ organization_id: number | null }>();
  return row?.organization_id === null || row?.organization_id === undefined ? null : Number(row.organization_id);
}

/** Stores an analysed table as a new pending version; rows go into JSON chunks. */
export async function storeVersion(db: Db, datasetId: number, report: TableReport, file: { name: string; format: 'csv' | 'xlsx' }, userId: number | null) {
  const last = await db.prepare('SELECT MAX(version_no) AS n FROM dataset_versions WHERE dataset_id = ?').bind(datasetId).first<number>('n');
  const versionNo = Number(last ?? 0) + 1;
  const { rows, ...summary } = report;
  const r = await db
    .prepare(
      `INSERT INTO dataset_versions (dataset_id, version_no, source_filename, source_format, row_count, column_count, columns_json, report_json, quality, status, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    )
    .bind(
      datasetId, versionNo, file.name.slice(0, 255), file.format, report.stats.rowCount, report.stats.columnCount,
      JSON.stringify(report.columns), JSON.stringify({ errors: summary.errors, warnings: summary.warnings, stats: summary.stats }),
      report.quality, userId, nowSql(),
    )
    .run();
  const versionId = Number(r.meta.last_row_id);
  const chunks: unknown[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK_ROWS) chunks.push([versionId, i / CHUNK_ROWS, JSON.stringify(rows.slice(i, i + CHUNK_ROWS))]);
  try {
    // 3 parameters per chunk → up to 80 chunks per statement (broker limit: 256 parameters).
    for (let i = 0; i < chunks.length; i += 80) {
      const part = chunks.slice(i, i + 80);
      await db.prepare(`INSERT INTO dataset_chunks (version_id, chunk_no, rows_json) VALUES ${part.map(() => '(?, ?, ?)').join(', ')}`).bind(...part.flat()).run();
    }
  } catch (error) {
    await db.prepare('DELETE FROM dataset_versions WHERE id = ?').bind(versionId).run();
    throw error;
  }
  return { versionId, versionNo };
}

/** Reads rows [offset, offset+limit) of a version, touching only the chunks needed. */
export async function readRows(db: Db, versionId: number, offset: number, limit: number): Promise<Cell[][]> {
  const first = Math.floor(offset / CHUNK_ROWS);
  const last = Math.floor((offset + limit - 1) / CHUNK_ROWS);
  const { results } = await db
    .prepare('SELECT chunk_no, rows_json FROM dataset_chunks WHERE version_id = ? AND chunk_no >= ? AND chunk_no <= ? ORDER BY chunk_no')
    .bind(versionId, first, last)
    .all<{ chunk_no: number; rows_json: string }>();
  const rows = results.flatMap((r) => JSON.parse(r.rows_json) as Cell[][]);
  const start = offset - first * CHUNK_ROWS;
  return rows.slice(start, start + limit);
}

export async function readAllRows(db: Db, versionId: number): Promise<Cell[][]> {
  const { results } = await db.prepare('SELECT rows_json FROM dataset_chunks WHERE version_id = ? ORDER BY chunk_no').bind(versionId).all<{ rows_json: string }>();
  return results.flatMap((r) => JSON.parse(r.rows_json) as Cell[][]);
}

export async function addEvent(db: Db, datasetId: number, userId: number | null, action: string, note: string | null = null) {
  await db.prepare('INSERT INTO dataset_events (dataset_id, user_id, action, note, created_at) VALUES (?, ?, ?, ?, ?)').bind(datasetId, userId, action, note, nowSql()).run();
}
