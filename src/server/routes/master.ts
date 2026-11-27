import { Hono } from 'hono';
import { organizationSchema, topicSchema } from '../../shared/schemas';
import { requireRole } from '../auth/session';
import type { AppEnv } from '../context';
import { nowSql } from '../db/migrations';
import { HttpError, isForeignKeyViolation, parseId, readJson, uniqueViolation, validate } from '../http';
import { logActivity } from '../services/activity';
import { uniqueSlug } from '../services/datasets';

/** Topics (themes) and organizations (data producers). Read: staff. Write: admin. */
export const masterRoutes = new Hono<AppEnv>();

masterRoutes.get('/topics', requireRole('admin', 'walidata', 'produsen'), async (c) => {
  const { results } = await c.get('bindings').db.prepare('SELECT t.*, (SELECT COUNT(*) FROM datasets d WHERE d.topic_id = t.id) AS dataset_count FROM topics t ORDER BY t.name').all();
  return c.json({ data: results });
});

masterRoutes.get('/organizations', requireRole('admin', 'walidata', 'produsen'), async (c) => {
  const { results } = await c
    .get('bindings')
    .db.prepare(
      `SELECT o.*, (SELECT COUNT(*) FROM datasets d WHERE d.organization_id = o.id) AS dataset_count,
              (SELECT COUNT(*) FROM users u WHERE u.organization_id = o.id) AS user_count FROM organizations o ORDER BY o.name`,
    )
    .all();
  return c.json({ data: results });
});

const TOPIC_UNIQUE = { name: ['name', 'Nama topik sudah ada.'] as [string, string], slug: ['name', 'Nama topik sudah ada.'] as [string, string] };
const ORG_UNIQUE = {
  acronym: ['acronym', 'Singkatan sudah dipakai.'] as [string, string],
  name: ['name', 'Nama produsen sudah ada.'] as [string, string],
  slug: ['name', 'Nama produsen sudah ada.'] as [string, string],
};

masterRoutes.post('/topics', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const input = validate(topicSchema, await readJson(c));
  const now = nowSql();
  try {
    const r = await db.prepare('INSERT INTO topics (slug, name, description, icon, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').bind(await uniqueSlug(db, 'topics', input.name), input.name, input.description, input.icon, now, now).run();
    await logActivity(c, { action: 'created', description: `Menambah topik ${input.name}`, subjectType: 'topic', subjectId: Number(r.meta.last_row_id) });
  } catch (error) {
    throw uniqueViolation(error, TOPIC_UNIQUE) ?? error;
  }
  return c.json({ message: 'Topik ditambahkan.' }, 201);
});

masterRoutes.put('/topics/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  if (!(await db.prepare('SELECT id FROM topics WHERE id = ?').bind(id).first())) throw new HttpError(404, 'Topik tidak ditemukan.');
  const input = validate(topicSchema, await readJson(c));
  try {
    await db.prepare('UPDATE topics SET name = ?, description = ?, icon = ?, updated_at = ? WHERE id = ?').bind(input.name, input.description, input.icon, nowSql(), id).run();
  } catch (error) {
    throw uniqueViolation(error, TOPIC_UNIQUE) ?? error;
  }
  await logActivity(c, { action: 'updated', description: `Mengubah topik ${input.name}`, subjectType: 'topic', subjectId: id });
  return c.json({ message: 'Topik diperbarui.' });
});

masterRoutes.delete('/topics/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const row = await db.prepare('SELECT name FROM topics WHERE id = ?').bind(id).first<{ name: string }>();
  if (!row) throw new HttpError(404, 'Topik tidak ditemukan.');
  try {
    await db.prepare('DELETE FROM topics WHERE id = ?').bind(id).run();
  } catch (error) {
    if (isForeignKeyViolation(error)) throw new HttpError(409, 'Topik masih dipakai dataset.');
    throw error;
  }
  await logActivity(c, { action: 'deleted', description: `Menghapus topik ${row.name}`, subjectType: 'topic', subjectId: id });
  return c.json({ message: 'Topik dihapus.' });
});

masterRoutes.post('/organizations', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const input = validate(organizationSchema, await readJson(c));
  const now = nowSql();
  try {
    const r = await db
      .prepare('INSERT INTO organizations (slug, name, acronym, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(await uniqueSlug(db, 'organizations', input.name), input.name, input.acronym, input.description, now, now)
      .run();
    await logActivity(c, { action: 'created', description: `Menambah produsen ${input.name}`, subjectType: 'organization', subjectId: Number(r.meta.last_row_id) });
  } catch (error) {
    throw uniqueViolation(error, ORG_UNIQUE) ?? error;
  }
  return c.json({ message: 'Produsen data ditambahkan.' }, 201);
});

masterRoutes.put('/organizations/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  if (!(await db.prepare('SELECT id FROM organizations WHERE id = ?').bind(id).first())) throw new HttpError(404, 'Produsen tidak ditemukan.');
  const input = validate(organizationSchema, await readJson(c));
  try {
    await db.prepare('UPDATE organizations SET name = ?, acronym = ?, description = ?, updated_at = ? WHERE id = ?').bind(input.name, input.acronym, input.description, nowSql(), id).run();
  } catch (error) {
    throw uniqueViolation(error, ORG_UNIQUE) ?? error;
  }
  await logActivity(c, { action: 'updated', description: `Mengubah produsen ${input.name}`, subjectType: 'organization', subjectId: id });
  return c.json({ message: 'Produsen data diperbarui.' });
});

masterRoutes.delete('/organizations/:id', requireRole('admin'), async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const row = await db.prepare('SELECT name FROM organizations WHERE id = ?').bind(id).first<{ name: string }>();
  if (!row) throw new HttpError(404, 'Produsen tidak ditemukan.');
  try {
    await db.prepare('DELETE FROM organizations WHERE id = ?').bind(id).run();
  } catch (error) {
    if (isForeignKeyViolation(error)) throw new HttpError(409, 'Produsen masih memiliki dataset.');
    throw error;
  }
  await logActivity(c, { action: 'deleted', description: `Menghapus produsen ${row.name}`, subjectType: 'organization', subjectId: id });
  return c.json({ message: 'Produsen data dihapus.' });
});
