import { Hono, type Context } from 'hono';
import { catalogFilterSchema, dataQuerySchema } from '../../shared/schemas';
import { toCsv, type ColumnInfo } from '../../shared/table';
import type { AppEnv } from '../context';
import { HttpError, likeTerm, validate } from '../http';
import { readAllRows, readRows } from '../services/datasets';

/**
 * Public, read-only open-data API (also used by the portal pages). No authentication, CORS open for GET,
 * only datasets with an approved (published) version are visible, and only that version's data.
 */
export const publicApi = new Hono<AppEnv>();

publicApi.use('*', async (c, next) => {
  await next();
  c.res.headers.set('Access-Control-Allow-Origin', '*');
  c.res.headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
});

const PUBLIC_COLUMNS = `d.slug, d.title, d.description, d.keywords, d.license, d.frequency, d.temporal_start, d.temporal_end,
  d.spatial_coverage, d.unit, d.source, d.methodology, d.published_at, d.updated_at, d.download_count, d.view_count,
  t.slug AS topic_slug, t.name AS topic_name, t.icon AS topic_icon, o.slug AS organization_slug, o.name AS organization_name, o.acronym AS organization_acronym,
  v.version_no, v.row_count, v.column_count, v.quality, v.columns_json`;
const FROM = `FROM datasets d
  JOIN topics t ON t.id = d.topic_id
  JOIN organizations o ON o.id = d.organization_id
  JOIN dataset_versions v ON v.id = d.published_version_id`;

const shape = (row: Record<string, unknown>) => {
  const { columns_json, ...rest } = row;
  return { ...rest, columns: JSON.parse(String(columns_json)) as ColumnInfo[] };
};

publicApi.get('/datasets', async (c) => {
  const { db } = c.get('bindings');
  const f = validate(catalogFilterSchema, c.req.query());
  const where = ['d.published_version_id IS NOT NULL'];
  const params: unknown[] = [];
  if (f.q) {
    where.push("(d.title LIKE ? ESCAPE '!' OR d.description LIKE ? ESCAPE '!' OR d.keywords LIKE ? ESCAPE '!')");
    params.push(likeTerm(f.q), likeTerm(f.q), likeTerm(f.q));
  }
  if (f.topic) (where.push('t.slug = ?'), params.push(f.topic));
  if (f.organization) (where.push('o.slug = ?'), params.push(f.organization));
  const order = { newest: 'd.published_at DESC, d.id DESC', popular: 'd.download_count DESC, d.id DESC', title: 'd.title ASC' }[f.sort];
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const total = Number((await db.prepare(`SELECT COUNT(*) AS n ${FROM} ${whereSql}`).bind(...params).first<number>('n')) ?? 0);
  const lastPage = Math.max(1, Math.ceil(total / f.per_page));
  const page = Math.min(f.page, lastPage);
  const { results } = await db
    .prepare(`SELECT ${PUBLIC_COLUMNS} ${FROM} ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .bind(...params, f.per_page, (page - 1) * f.per_page)
    .all<Record<string, unknown>>();
  return c.json({ data: results.map(shape), meta: { total, page, per_page: f.per_page, last_page: lastPage } });
});

async function findPublished(c: Context<AppEnv>) {
  const row = await c
    .get('bindings')
    .db.prepare(`SELECT d.id, d.published_version_id, ${PUBLIC_COLUMNS} ${FROM} WHERE d.slug = ? AND d.published_version_id IS NOT NULL`)
    .bind(c.req.param('slug'))
    .first<Record<string, unknown> & { id: number; published_version_id: number }>();
  if (!row) throw new HttpError(404, 'Dataset tidak ditemukan atau belum terbit.');
  return row;
}

publicApi.get('/datasets/:slug', async (c) => {
  const { db } = c.get('bindings');
  const row = await findPublished(c);
  if (c.req.query('view') === '1') await db.prepare('UPDATE datasets SET view_count = view_count + 1 WHERE id = ?').bind(row.id).run();
  const { results: versions } = await db
    .prepare(
      `SELECT version_no, row_count, quality, status, reviewed_at AS published_at FROM dataset_versions
        WHERE dataset_id = ? AND status IN ('published', 'superseded') ORDER BY version_no DESC`,
    )
    .bind(row.id)
    .all();
  const { id: _id, published_version_id: _v, ...rest } = row;
  return c.json({ data: { ...shape(rest), versions } });
});

publicApi.get('/datasets/:slug/data', async (c) => {
  const row = await findPublished(c);
  const q = validate(dataQuerySchema, c.req.query());
  const columns = JSON.parse(String(row.columns_json)) as ColumnInfo[];
  const rows = q.offset < Number(row.row_count) ? await readRows(c.get('bindings').db, row.published_version_id, q.offset, q.limit) : [];
  return c.json({
    columns: columns.map((col) => ({ key: col.key, name: col.name, type: col.type })),
    data: rows.map((r) => Object.fromEntries(columns.map((col, i) => [col.key, r[i] ?? null]))),
    meta: { total: Number(row.row_count), offset: q.offset, limit: q.limit },
  });
});

/** Full download. Counts downloads; `format=json` also feeds the browser-side XLSX export. */
publicApi.get('/datasets/:slug/download', async (c) => {
  const { db } = c.get('bindings');
  const row = await findPublished(c);
  const format = c.req.query('format') === 'json' ? 'json' : 'csv';
  const columns = JSON.parse(String(row.columns_json)) as ColumnInfo[];
  const rows = await readAllRows(db, row.published_version_id);
  await db.prepare('UPDATE datasets SET download_count = download_count + 1 WHERE id = ?').bind(row.id).run();
  const filename = `${row.slug}-v${row.version_no}`;
  if (format === 'json') {
    return c.json(
      { dataset: row.title, license: row.license, source: row.source, version: row.version_no, columns: columns.map((col) => ({ key: col.key, name: col.name, type: col.type })), data: rows.map((r) => Object.fromEntries(columns.map((col, i) => [col.key, r[i] ?? null]))) },
      200,
      { 'Content-Disposition': `attachment; filename="${filename}.json"` },
    );
  }
  return new Response('﻿' + toCsv(columns.map((col) => col.name), rows), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}.csv"`,
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    },
  });
});

publicApi.get('/topics', async (c) => {
  const { results } = await c
    .get('bindings')
    .db.prepare(
      `SELECT t.slug, t.name, t.description, t.icon,
              (SELECT COUNT(*) FROM datasets d WHERE d.topic_id = t.id AND d.published_version_id IS NOT NULL) AS dataset_count
         FROM topics t ORDER BY t.name`,
    )
    .all();
  return c.json({ data: results });
});

publicApi.get('/organizations', async (c) => {
  const { results } = await c
    .get('bindings')
    .db.prepare(
      `SELECT o.slug, o.name, o.acronym, o.description,
              (SELECT COUNT(*) FROM datasets d WHERE d.organization_id = o.id AND d.published_version_id IS NOT NULL) AS dataset_count
         FROM organizations o ORDER BY o.name`,
    )
    .all();
  return c.json({ data: results });
});

publicApi.get('/stats', async (c) => {
  const { db } = c.get('bindings');
  const [totals, rows, recent, popular] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS datasets, COALESCE(SUM(d.download_count), 0) AS downloads, COUNT(DISTINCT d.organization_id) AS organizations, COUNT(DISTINCT d.topic_id) AS topics
           FROM datasets d WHERE d.published_version_id IS NOT NULL`,
      )
      .first<Record<string, number>>(),
    db.prepare('SELECT COALESCE(SUM(v.row_count), 0) AS n FROM datasets d JOIN dataset_versions v ON v.id = d.published_version_id').first<number>('n'),
    db.prepare(`SELECT d.slug, d.title, o.acronym AS organization_acronym, d.published_at ${FROM} ORDER BY d.published_at DESC LIMIT 5`).all(),
    db.prepare(`SELECT d.slug, d.title, o.acronym AS organization_acronym, d.download_count ${FROM} ORDER BY d.download_count DESC LIMIT 5`).all(),
  ]);
  return c.json({
    totals: {
      datasets: Number(totals?.datasets ?? 0),
      downloads: Number(totals?.downloads ?? 0),
      organizations: Number(totals?.organizations ?? 0),
      topics: Number(totals?.topics ?? 0),
      rows: Number(rows ?? 0),
    },
    recent: recent.results,
    popular: popular.results,
  });
});
