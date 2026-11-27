import { Hono, type Context } from 'hono';
import { PAGE_SIZE } from '../../shared/constants';
import { userCreateSchema, userUpdateSchema } from '../../shared/schemas';
import { hashPassword } from '../auth/password';
import { requireRole } from '../auth/session';
import type { AppEnv } from '../context';
import { nowSql } from '../db/migrations';
import { isProtectedDemoAccount } from '../db/seed';
import { HttpError, likeTerm, parseId, readJson, uniqueViolation, validate } from '../http';
import { diff, logActivity } from '../services/activity';

/** Account management — administrator only. There is no public self-registration. */
export const userRoutes = new Hono<AppEnv>();
userRoutes.use('*', requireRole('admin'));

/** Producers must belong to an organization; other roles are not bound to one. */
async function producerOrganization(c: Context<AppEnv>, role: string, organizationId: number | null) {
  if (role !== 'produsen') return null;
  if (!organizationId || !(await c.get('bindings').db.prepare('SELECT id FROM organizations WHERE id = ?').bind(organizationId).first())) {
    throw new HttpError(422, 'Produsen data wajib memilih organisasi.', { organization_id: ['Pilih organisasi produsen.'] });
  }
  return organizationId;
}

const USER_UNIQUE = {
  email: ['email', 'Email sudah dipakai akun lain.'] as [string, string],
};

userRoutes.get('/', async (c) => {
  const { db } = c.get('bindings');
  const q = (c.req.query('q') ?? '').trim().slice(0, 100);
  const role = c.req.query('role');
  const where: string[] = [];
  const params: unknown[] = [];
  if (q) {
    where.push("(u.name LIKE ? ESCAPE '!' OR u.email LIKE ? ESCAPE '!')");
    params.push(likeTerm(q), likeTerm(q));
  }
  if (role && ['admin', 'walidata', 'produsen'].includes(role)) {
    where.push('u.role = ?');
    params.push(role);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = Number((await db.prepare(`SELECT COUNT(*) AS n FROM users u ${whereSql}`).bind(...params).first<number>('n')) ?? 0);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(c.req.query('page')) || 1), lastPage);
  const { results } = await db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.organization_id, u.is_active, u.last_login_at, u.created_at, o.acronym AS organization_acronym
         FROM users u LEFT JOIN organizations o ON o.id = u.organization_id ${whereSql} ORDER BY u.name LIMIT ? OFFSET ?`,
    )
    .bind(...params, PAGE_SIZE, (page - 1) * PAGE_SIZE)
    .all();
  return c.json({ data: results, meta: { total, page, per_page: PAGE_SIZE, last_page: lastPage } });
});

userRoutes.get('/:id', async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const user = await db
    .prepare(
      'SELECT u.id, u.name, u.email, u.role, u.organization_id, u.is_active, u.last_login_at FROM users u WHERE u.id = ?',
    )
    .bind(id)
    .first();
  if (!user) throw new HttpError(404, 'Akun tidak ditemukan.');
  return c.json({ data: user });
});

userRoutes.post('/', async (c) => {
  const { db } = c.get('bindings');
  const input = validate(userCreateSchema, await readJson(c));
  const organizationId = await producerOrganization(c, input.role, input.organization_id);
  const now = nowSql();
  try {
    const r = await db
      .prepare('INSERT INTO users (name, email, password_hash, role, organization_id, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(input.name, input.email, await hashPassword(input.password), input.role, organizationId, input.is_active ? 1 : 0, now, now)
      .run();
    await logActivity(c, { action: 'created', description: `Membuat akun ${input.email} (${input.role})`, subjectType: 'user', subjectId: Number(r.meta.last_row_id) });
  } catch (error) {
    throw uniqueViolation(error, USER_UNIQUE) ?? error;
  }
  return c.json({ message: 'Akun berhasil dibuat.' }, 201);
});

userRoutes.put('/:id', async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  const me = c.get('user');
  const before = await db.prepare('SELECT id, name, email, role, organization_id, is_active FROM users WHERE id = ?').bind(id).first<Record<string, unknown>>();
  if (!before) throw new HttpError(404, 'Akun tidak ditemukan.');
  const input = validate(userUpdateSchema, await readJson(c));
  if (
    isProtectedDemoAccount(c.get('bindings').demoMode, String(before.email)) &&
    (input.password || input.email !== before.email || input.role !== before.role || !input.is_active)
  ) {
    throw new HttpError(403, 'Akun demo bersama dilindungi: email, peran, status, dan kata sandinya tidak dapat diubah.');
  }
  if (id === me.id && (input.role !== 'admin' || !input.is_active)) {
    throw new HttpError(422, 'Anda tidak dapat menurunkan peran atau menonaktifkan akun sendiri.', { role: ['Tidak dapat mengubah peran/status akun sendiri.'] });
  }
  const organizationId = await producerOrganization(c, input.role, input.organization_id);
  try {
    await db
      .prepare('UPDATE users SET name = ?, email = ?, role = ?, organization_id = ?, is_active = ?, updated_at = ? WHERE id = ?')
      .bind(input.name, input.email, input.role, organizationId, input.is_active ? 1 : 0, nowSql(), id)
      .run();
  } catch (error) {
    throw uniqueViolation(error, USER_UNIQUE) ?? error;
  }
  if (input.password) {
    await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(input.password), id).run();
  }
  // Role, status or password changes take effect immediately: end the user's other sessions.
  if (input.password || !input.is_active || input.role !== before.role) {
    await db.prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?').bind(id, c.get('sessionId')).run();
  }
  const changes = diff(before, { ...input, organization_id: organizationId, is_active: input.is_active ? 1 : 0, password: undefined });
  if (input.password) changes.password = { from: '[redacted]', to: '[redacted]' };
  await logActivity(c, { action: 'updated', description: `Mengubah akun ${input.email}`, subjectType: 'user', subjectId: id, properties: { changes } });
  return c.json({ message: 'Akun berhasil diperbarui.' });
});

userRoutes.delete('/:id', async (c) => {
  const { db } = c.get('bindings');
  const id = parseId(c.req.param('id'));
  if (id === c.get('user').id) throw new HttpError(422, 'Anda tidak dapat menghapus akun sendiri.');
  const user = await db.prepare('SELECT email FROM users WHERE id = ?').bind(id).first<{ email: string }>();
  if (!user) throw new HttpError(404, 'Akun tidak ditemukan.');
  if (isProtectedDemoAccount(c.get('bindings').demoMode, user.email)) throw new HttpError(403, 'Akun demo bersama tidak dapat dihapus.');
  await db.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
  await logActivity(c, { action: 'deleted', description: `Menghapus akun ${user.email}`, subjectType: 'user', subjectId: id });
  return c.json({ message: 'Akun berhasil dihapus.' });
});
