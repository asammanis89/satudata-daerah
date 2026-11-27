import { Hono } from 'hono';
import type { AppEnv } from '../context';
import { userOrganization } from '../services/datasets';

/** Staff dashboard: review queue for walidata/admin, own catalogue status for producers. */
export const dashboardRoutes = new Hono<AppEnv>();

dashboardRoutes.get('/', async (c) => {
  const { db } = c.get('bindings');
  const user = c.get('user');
  const org = user.role === 'produsen' ? await userOrganization(c) : null;
  const scope = org ? 'WHERE d.organization_id = ?' : '';
  const params = org ? [org] : [];
  const [byStatus, queue, lowQuality, downloads, byTopic] = await Promise.all([
    db.prepare(`SELECT d.status AS label, COUNT(*) AS total FROM datasets d ${scope} GROUP BY d.status`).bind(...params).all<{ label: string; total: number }>(),
    db
      .prepare(
        `SELECT d.id, d.title, d.status, d.updated_at, o.acronym AS organization_acronym,
                (SELECT v.quality FROM dataset_versions v WHERE v.dataset_id = d.id AND v.status = 'pending' ORDER BY v.version_no DESC LIMIT 1) AS pending_quality
           FROM datasets d JOIN organizations o ON o.id = d.organization_id
          ${org ? 'WHERE d.organization_id = ? AND' : 'WHERE'} d.status IN ('diajukan', 'revisi', 'draft')
          ORDER BY CASE d.status WHEN 'diajukan' THEN 0 WHEN 'revisi' THEN 1 ELSE 2 END, d.updated_at DESC LIMIT 10`,
      )
      .bind(...params)
      .all(),
    db
      .prepare(
        `SELECT d.id, d.title, v.quality FROM datasets d JOIN dataset_versions v ON v.id = d.published_version_id
          ${scope} ORDER BY v.quality ASC LIMIT 5`,
      )
      .bind(...params)
      .all(),
    db.prepare(`SELECT COALESCE(SUM(d.download_count), 0) AS downloads, COALESCE(SUM(d.view_count), 0) AS views FROM datasets d ${scope}`).bind(...params).first<{ downloads: number; views: number }>(),
    db
      .prepare(
        `SELECT t.name AS label, COUNT(d.id) AS total FROM topics t
           LEFT JOIN datasets d ON d.topic_id = t.id AND d.published_version_id IS NOT NULL ${org ? 'AND d.organization_id = ?' : ''}
          GROUP BY t.id, t.name ORDER BY total DESC, t.name`,
      )
      .bind(...params)
      .all<{ label: string; total: number }>(),
  ]);
  const count = Object.fromEntries(byStatus.results.map((r) => [r.label, Number(r.total)]));
  return c.json({
    role: user.role,
    counts: { draft: count.draft ?? 0, diajukan: count.diajukan ?? 0, revisi: count.revisi ?? 0, terbit: count.terbit ?? 0 },
    downloads: Number(downloads?.downloads ?? 0),
    views: Number(downloads?.views ?? 0),
    queue: queue.results,
    low_quality: lowQuality.results,
    by_topic: byTopic.results.map((r) => ({ label: r.label, total: Number(r.total) })),
  });
});
