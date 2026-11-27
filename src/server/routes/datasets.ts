import { Hono, type Context } from 'hono';
import { MAX_UPLOAD_BYTES, PAGE_SIZE, PREVIEW_PAGE_SIZE } from '../../shared/constants';
import { approveSchema, dataQuerySchema, datasetSchema, reviewSchema, staffFilterSchema } from '../../shared/schemas';
import { analyzeTable, parseCsv } from '../../shared/table';
import { requireRole } from '../auth/session';
import type { AppEnv } from '../context';
import { nowSql } from '../db/migrations';
import { atomic } from '../db/transaction';
import { HttpError, likeTerm, parseId, readJson, validate } from '../http';
import { diff, logActivity } from '../services/activity';
import { addEvent, assertCanManage, metadataCompleteness, readRows, storeVersion, uniqueSlug, userOrganization } from '../services/datasets';

/** Staff workspace: producers manage their organization's datasets; walidata/admin review and publish. */
export const datasetRoutes = new Hono<AppEnv>();
datasetRoutes.use('*', requireRole('admin', 'walidata', 'produsen'));

async function load(c: Context<AppEnv>) {
  const row = await c
    .get('bindings')
    .db.prepare(
      `SELECT d.*, t.name AS topic_name, o.name AS organization_name, o.acronym AS organization_acronym
         FROM datasets d JOIN topics t ON t.id = d.topic_id JOIN organizations o ON o.id = d.organization_id WHERE d.id = ?`,
    )
    .bind(parseId(c.req.param('id')))
    .first<Record<string, any>>();
  if (!row) throw new HttpError(404, 'Dataset tidak ditemukan.');
  if (c.get('user').role === 'produsen') assertCanManage({ ...c.get('user'), organization_id: await userOrganization(c) }, { organization_id: Number(row.organization_id) });
  return row;
}

async function latestPending(c: Context<AppEnv>, datasetId: number) {
  return c
    .get('bindings')
    .db.prepare("SELECT * FROM dataset_versions WHERE dataset_id = ? AND status = 'pending' ORDER BY version_no DESC LIMIT 1")
    .bind(datasetId)
    .first<Record<string, any>>();
}

datasetRoutes.get('/', async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const f = validate(staffFilterSchema, c.req.query());
  const where: string[] = [];
  const params: unknown[] = [];
  if (user.role === 'produsen') (where.push('d.organization_id = ?'), params.push(await userOrganization(c)));
  if (f.status) (where.push('d.status = ?'), params.push(f.status));
  if (f.q) (where.push("(d.title LIKE ? ESCAPE '!' OR d.keywords LIKE ? ESCAPE '!')"), params.push(likeTerm(f.q), likeTerm(f.q)));
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = Number((await db.prepare(`SELECT COUNT(*) AS n FROM datasets d ${whereSql}`).bind(...params).first<number>('n')) ?? 0);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(f.page, lastPage);
  const { results } = await db
    .prepare(
      `SELECT d.id, d.slug, d.title, d.status, d.updated_at, d.published_version_id, d.download_count, o.acronym AS organization_acronym, t.name AS topic_name,
              (SELECT MAX(v.version_no) FROM dataset_versions v WHERE v.dataset_id = d.id) AS latest_version
         FROM datasets d JOIN organizations o ON o.id = d.organization_id JOIN topics t ON t.id = d.topic_id
         ${whereSql} ORDER BY CASE d.status WHEN 'diajukan' THEN 0 WHEN 'revisi' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END, d.updated_at DESC LIMIT ? OFFSET ?`,
    )
    .bind(...params, PAGE_SIZE, (page - 1) * PAGE_SIZE)
    .all();
  return c.json({ data: results, meta: { total, page, per_page: PAGE_SIZE, last_page: lastPage } });
});

datasetRoutes.post('/', requireRole('admin', 'produsen'), async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const input = validate(datasetSchema, await readJson(c));
  const organizationId = user.role === 'produsen' ? await userOrganization(c) : input.organization_id;
  if (!organizationId) throw new HttpError(422, 'Pilih produsen data.', { organization_id: ['Wajib dipilih.'] });
  await assertRefs(c, input.topic_id, organizationId);
  const now = nowSql();
  const r = await db
    .prepare(
      `INSERT INTO datasets (slug, title, description, topic_id, organization_id, keywords, license, frequency, temporal_start, temporal_end,
         spatial_coverage, unit, source, methodology, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
    )
    .bind(
      await uniqueSlug(db, 'datasets', input.title), input.title, input.description, input.topic_id, organizationId, input.keywords, input.license,
      input.frequency, input.temporal_start, input.temporal_end, input.spatial_coverage, input.unit, input.source, input.methodology, user.id, now, now,
    )
    .run();
  const id = Number(r.meta.last_row_id);
  await addEvent(db, id, user.id, 'created');
  await logActivity(c, { action: 'created', description: `Membuat dataset "${input.title}"`, subjectType: 'dataset', subjectId: id });
  return c.json({ message: 'Dataset dibuat sebagai draf. Lanjutkan dengan mengunggah data.', id }, 201);
});

async function assertRefs(c: Context<AppEnv>, topicId: number, organizationId: number) {
  const { db } = c.get('bindings');
  const errors: Record<string, string[]> = {};
  if (!(await db.prepare('SELECT id FROM topics WHERE id = ?').bind(topicId).first())) errors.topic_id = ['Topik tidak ditemukan.'];
  if (!(await db.prepare('SELECT id FROM organizations WHERE id = ?').bind(organizationId).first())) errors.organization_id = ['Produsen tidak ditemukan.'];
  if (Object.keys(errors).length) throw new HttpError(422, 'Data yang dikirim belum valid.', errors);
}

datasetRoutes.get('/:id', async (c) => {
  const { db } = c.get('bindings');
  const d = await load(c);
  const [versions, events] = await Promise.all([
    db
      .prepare(
        `SELECT v.id, v.version_no, v.source_filename, v.source_format, v.row_count, v.column_count, v.quality, v.status, v.note, v.created_at, v.reviewed_at,
                v.columns_json, v.report_json, u.name AS created_by_name, r.name AS reviewed_by_name
           FROM dataset_versions v LEFT JOIN users u ON u.id = v.created_by LEFT JOIN users r ON r.id = v.reviewed_by
          WHERE v.dataset_id = ? ORDER BY v.version_no DESC`,
      )
      .bind(d.id)
      .all<Record<string, any>>(),
    db.prepare('SELECT e.action, e.note, e.created_at, u.name AS user_name FROM dataset_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.dataset_id = ? ORDER BY e.created_at DESC, e.id DESC').bind(d.id).all(),
  ]);
  return c.json({
    data: {
      ...d,
      completeness: metadataCompleteness(d),
      versions: versions.results.map(({ columns_json, report_json, ...v }) => ({ ...v, columns: JSON.parse(columns_json), report: JSON.parse(report_json) })),
      events: events.results,
    },
  });
});

datasetRoutes.put('/:id', requireRole('admin', 'produsen'), async (c) => {
  const { db } = c.get('bindings');
  const before = await load(c);
  const input = validate(datasetSchema, await readJson(c));
  const organizationId = c.get('user').role === 'produsen' ? Number(before.organization_id) : (input.organization_id ?? Number(before.organization_id));
  await assertRefs(c, input.topic_id, organizationId);
  await db
    .prepare(
      `UPDATE datasets SET title = ?, description = ?, topic_id = ?, organization_id = ?, keywords = ?, license = ?, frequency = ?, temporal_start = ?,
         temporal_end = ?, spatial_coverage = ?, unit = ?, source = ?, methodology = ?, updated_at = ? WHERE id = ?`,
    )
    .bind(input.title, input.description, input.topic_id, organizationId, input.keywords, input.license, input.frequency, input.temporal_start, input.temporal_end, input.spatial_coverage, input.unit, input.source, input.methodology, nowSql(), before.id)
    .run();
  const changes = diff(before, { ...input, organization_id: organizationId });
  await addEvent(db, Number(before.id), c.get('user').id, 'metadata_updated', Object.keys(changes).join(', ') || null);
  await logActivity(c, { action: 'updated', description: `Mengubah metadata "${input.title}"`, subjectType: 'dataset', subjectId: Number(before.id), properties: { changes } });
  return c.json({ message: 'Metadata disimpan.' });
});

/** Only datasets that were never published can be deleted (published open data stays citable). */
datasetRoutes.delete('/:id', requireRole('admin', 'produsen'), async (c) => {
  const { db } = c.get('bindings');
  const d = await load(c);
  if (d.published_version_id) throw new HttpError(409, 'Dataset yang sudah terbit tidak dapat dihapus.');
  await db.prepare('DELETE FROM datasets WHERE id = ?').bind(d.id).run();
  await logActivity(c, { action: 'deleted', description: `Menghapus dataset draf "${d.title}"`, subjectType: 'dataset', subjectId: Number(d.id) });
  return c.json({ message: 'Dataset dihapus.' });
});

/**
 * Upload a new data version as CSV text. XLSX files are converted to CSV in the browser first;
 * the server always parses and validates the CSV itself, so the browser preview is never trusted.
 */
datasetRoutes.post('/:id/versions', requireRole('admin', 'produsen'), async (c) => {
  const { db } = c.get('bindings');
  const d = await load(c);
  if (d.status === 'diajukan') throw new HttpError(409, 'Dataset sedang diverifikasi. Tunggu hasil verifikasi sebelum mengunggah versi baru.');
  if (Number(c.req.header('content-length') ?? 0) > MAX_UPLOAD_BYTES + 64 * 1024) throw new HttpError(413, 'Ukuran berkas maksimal 2 MB.');
  let body: Record<string, string | File | (string | File)[]>;
  try {
    body = await c.req.parseBody();
  } catch {
    throw new HttpError(400, 'Form unggah tidak valid.');
  }
  const file = body.file;
  if (!(file instanceof File) || file.size === 0) throw new HttpError(422, 'Pilih berkas CSV.', { file: ['Pilih berkas CSV atau Excel.'] });
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, 'Ukuran berkas maksimal 2 MB.', { file: ['Ukuran berkas maksimal 2 MB.'] });
  const sourceFormat = body.source_format === 'xlsx' ? 'xlsx' : 'csv';
  const text = new TextDecoder('utf-8', { fatal: false, ignoreBOM: false }).decode(await file.arrayBuffer());
  if (/\u0000/.test(text.slice(0, 1000))) throw new HttpError(415, 'Berkas bukan teks CSV.', { file: ['Berkas bukan teks CSV.'] });

  const report = analyzeTable(parseCsv(text));
  if (report.errors.length) {
    const { rows: _rows, ...summary } = report;
    return c.json({ message: 'Data belum memenuhi syarat. Perbaiki kesalahan berikut lalu unggah ulang.', report: summary }, 422);
  }
  // A newer upload replaces an earlier pending one: keep its row (version numbers are never reused), drop its data.
  await atomic(db, [
    db.prepare("DELETE FROM dataset_chunks WHERE version_id IN (SELECT id FROM dataset_versions WHERE dataset_id = ? AND status = 'pending')").bind(d.id),
    db.prepare("UPDATE dataset_versions SET status = 'rejected', note = 'Diganti unggahan baru' WHERE dataset_id = ? AND status = 'pending'").bind(d.id),
  ]);
  const original = typeof body.original_name === 'string' && body.original_name ? body.original_name : file.name;
  const { versionId, versionNo } = await storeVersion(db, Number(d.id), report, { name: original, format: sourceFormat }, c.get('user').id);
  await db.prepare('UPDATE datasets SET updated_at = ? WHERE id = ?').bind(nowSql(), d.id).run();
  await addEvent(db, Number(d.id), c.get('user').id, 'uploaded', `Versi ${versionNo} (${report.stats.rowCount} baris, kualitas ${report.quality})`);
  await logActivity(c, { action: 'uploaded', description: `Unggah data "${d.title}" versi ${versionNo}`, subjectType: 'dataset', subjectId: Number(d.id), properties: { rows: report.stats.rowCount, quality: report.quality } });
  const { rows: _r, ...summary } = report;
  return c.json({ message: `Versi ${versionNo} tersimpan. Ajukan untuk verifikasi bila sudah sesuai.`, version_id: versionId, report: summary }, 201);
});

datasetRoutes.get('/:id/versions/:versionId/rows', async (c) => {
  const { db } = c.get('bindings');
  const d = await load(c);
  const version = await db.prepare('SELECT id, row_count, columns_json FROM dataset_versions WHERE id = ? AND dataset_id = ?').bind(parseId(c.req.param('versionId')), d.id).first<Record<string, any>>();
  if (!version) throw new HttpError(404, 'Versi tidak ditemukan.');
  const q = validate(dataQuerySchema, { limit: PREVIEW_PAGE_SIZE, ...c.req.query() });
  return c.json({ columns: JSON.parse(version.columns_json), rows: await readRows(db, Number(version.id), q.offset, q.limit), meta: { total: Number(version.row_count), offset: q.offset, limit: q.limit } });
});

datasetRoutes.post('/:id/submit', requireRole('admin', 'produsen'), async (c) => {
  const { db } = c.get('bindings');
  const d = await load(c);
  if (d.status === 'diajukan') throw new HttpError(409, 'Dataset sudah diajukan.');
  const pending = await latestPending(c, Number(d.id));
  if (!pending) throw new HttpError(422, 'Unggah data terlebih dahulu sebelum mengajukan verifikasi.');
  const completeness = metadataCompleteness(d);
  if (completeness.score < 75) throw new HttpError(422, `Metadata belum lengkap (${completeness.score}%). Lengkapi: ${completeness.missing.join(', ')}.`);
  await atomic(db, [
    db.prepare("UPDATE datasets SET status = 'diajukan', updated_at = ? WHERE id = ?").bind(nowSql(), d.id),
    db.prepare("INSERT INTO dataset_events (dataset_id, user_id, action, note, created_at) VALUES (?, ?, 'submitted', ?, ?)").bind(d.id, c.get('user').id, `Versi ${pending.version_no}`, nowSql()),
  ]);
  await logActivity(c, { action: 'submitted', description: `Mengajukan verifikasi "${d.title}"`, subjectType: 'dataset', subjectId: Number(d.id) });
  return c.json({ message: 'Dataset diajukan ke walidata untuk verifikasi.' });
});

datasetRoutes.post('/:id/approve', requireRole('admin', 'walidata'), async (c) => {
  const { db } = c.get('bindings');
  const d = await load(c);
  if (d.status !== 'diajukan') throw new HttpError(409, 'Hanya dataset berstatus "Menunggu verifikasi" yang dapat disetujui.');
  const pending = await latestPending(c, Number(d.id));
  if (!pending) throw new HttpError(409, 'Tidak ada versi yang menunggu verifikasi.');
  const input = validate(approveSchema, await readJson(c).catch(() => ({})));
  const now = nowSql();
  await atomic(db, [
    db.prepare("UPDATE dataset_versions SET status = 'superseded' WHERE dataset_id = ? AND status = 'published'").bind(d.id),
    db.prepare("UPDATE dataset_versions SET status = 'published', note = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?").bind(input.note, c.get('user').id, now, pending.id),
    db.prepare("UPDATE datasets SET status = 'terbit', published_version_id = ?, published_at = COALESCE(published_at, ?), review_note = NULL, updated_at = ? WHERE id = ?").bind(pending.id, now, now, d.id),
    db.prepare("INSERT INTO dataset_events (dataset_id, user_id, action, note, created_at) VALUES (?, ?, 'approved', ?, ?)").bind(d.id, c.get('user').id, input.note ?? `Versi ${pending.version_no} diterbitkan`, now),
  ]);
  await logActivity(c, { action: 'approved', description: `Menerbitkan "${d.title}" versi ${pending.version_no}`, subjectType: 'dataset', subjectId: Number(d.id) });
  return c.json({ message: `Versi ${pending.version_no} diterbitkan di portal.` });
});

datasetRoutes.post('/:id/revise', requireRole('admin', 'walidata'), async (c) => {
  const { db } = c.get('bindings');
  const d = await load(c);
  if (d.status !== 'diajukan') throw new HttpError(409, 'Hanya dataset berstatus "Menunggu verifikasi" yang dapat dikembalikan.');
  const input = validate(reviewSchema, await readJson(c));
  // The pending version stays pending: the producer may fix metadata and resubmit, or upload a corrected file.
  const now = nowSql();
  await atomic(db, [
    db.prepare("UPDATE datasets SET status = 'revisi', review_note = ?, updated_at = ? WHERE id = ?").bind(input.note, now, d.id),
    db.prepare("INSERT INTO dataset_events (dataset_id, user_id, action, note, created_at) VALUES (?, ?, 'revision_requested', ?, ?)").bind(d.id, c.get('user').id, input.note, now),
  ]);
  await logActivity(c, { action: 'revision_requested', description: `Meminta revisi "${d.title}"`, subjectType: 'dataset', subjectId: Number(d.id) });
  return c.json({ message: 'Dataset dikembalikan ke produsen dengan catatan revisi.' });
});

