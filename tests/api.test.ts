import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { closeTestDatabase, createTestApp, csvForm, validDataset } from './helpers';

afterAll(closeTestDatabase);

let t: Awaited<ReturnType<typeof createTestApp>>;
let admin: string, walidata: string, produsen: string, produsen2: string;

beforeEach(async () => {
  t = await createTestApp();
  [admin, walidata, produsen, produsen2] = await Promise.all([t.login('admin'), t.login('walidata'), t.login('produsen'), t.login('produsen2')]);
});

const GOOD_CSV = 'Kecamatan;Tahun;Posyandu Aktif;Rasio\nSukamaju;2024;34;0,85\nMekarsari;2024;28;0,9\nSukamaju;2025;36;0,88\n';

async function createDraft(cookie = produsen, overrides: Record<string, unknown> = {}) {
  const res = await t.request('/datasets', { method: 'POST', cookie, json: validDataset(overrides) });
  expect(res.status).toBe(201);
  return (await res.json()).id as number;
}

describe('public open-data API', () => {
  it('lists only published datasets with search, filters and pagination', async () => {
    const res = await t.request('/v1/datasets?per_page=5');
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    const body = await res.json();
    expect(body.meta.total).toBe(9); // 12 seeded: draft, submitted-only and revision-only are hidden; DBD stays public on v1 while v2 is reviewed
    expect(body.data).toHaveLength(5);
    const drafts = await t.db.prepare("SELECT slug FROM datasets WHERE published_version_id IS NULL").all<{ slug: string }>();
    expect(drafts.results.length).toBe(3);
    for (const d of drafts.results) expect((await t.request(`/v1/datasets/${d.slug}`)).status).toBe(404);
    const search = await (await t.request('/v1/datasets?q=sampah')).json();
    expect(search.data.every((d: any) => /sampah/i.test(d.title + d.description + d.keywords))).toBe(true);
    const topic = await (await t.request('/v1/datasets?topic=kesehatan')).json();
    expect(topic.data.every((d: any) => d.topic_slug === 'kesehatan')).toBe(true);
  });

  it('returns metadata, typed columns and paginated rows', async () => {
    const slug = 'angka-partisipasi-sekolah-menurut-jenjang';
    const meta = await (await t.request(`/v1/datasets/${slug}`)).json();
    expect(meta.data.columns.map((c: any) => c.type)).toEqual(['year', 'text', 'decimal']);
    const page = await (await t.request(`/v1/datasets/${slug}/data?limit=4&offset=2`)).json();
    expect(page.data).toHaveLength(4);
    expect(page.meta.total).toBe(18);
    expect(typeof page.data[0].aps).toBe('number'); // "98,12" (Indonesian notation) converted to 98.12
  });

  it('downloads CSV/JSON and counts downloads', async () => {
    const slug = 'volume-sampah-terangkut-per-bulan';
    const before = await t.db.prepare('SELECT download_count FROM datasets WHERE slug = ?').bind(slug).first<number>('download_count');
    const csv = await t.request(`/v1/datasets/${slug}/download?format=csv`);
    expect(csv.headers.get('content-type')).toContain('text/csv');
    const text = await csv.text();
    expect(text.split('\r\n')[0]).toContain('Bulan');
    expect(text.trim().split('\r\n')).toHaveLength(25);
    const json = await (await t.request(`/v1/datasets/${slug}/download?format=json`)).json();
    expect(json.data).toHaveLength(24);
    const after = await t.db.prepare('SELECT download_count FROM datasets WHERE slug = ?').bind(slug).first<number>('download_count');
    expect(Number(after)).toBe(Number(before) + 2);
  });

  it('keeps serving the last approved version while an update is under review', async () => {
    const slug = 'kasus-demam-berdarah-dengue-per-bulan';
    const meta = await (await t.request(`/v1/datasets/${slug}`)).json();
    expect(meta.data.version_no).toBe(1);
    const status = await t.db.prepare('SELECT status FROM datasets WHERE slug = ?').bind(slug).first<string>('status');
    expect(status).toBe('diajukan');
  });

  it('exposes stats, topics and organizations', async () => {
    const stats = await (await t.request('/v1/stats')).json();
    expect(stats.totals.datasets).toBe(9);
    expect(stats.totals.rows).toBeGreaterThan(100);
    expect((await (await t.request('/v1/topics')).json()).data).toHaveLength(8);
    expect((await (await t.request('/v1/organizations')).json()).data).toHaveLength(6);
  });
});

describe('producer workflow', () => {
  it('creates a draft, uploads a valid CSV, submits, and walidata publishes it', async () => {
    const id = await createDraft();
    // Submitting without data is refused.
    expect((await t.request(`/datasets/${id}/submit`, { method: 'POST', cookie: produsen })).status).toBe(422);
    const up = await t.request(`/datasets/${id}/versions`, { method: 'POST', cookie: produsen, body: csvForm(GOOD_CSV) });
    expect(up.status).toBe(201);
    const upBody = await up.json();
    expect(upBody.report.stats.rowCount).toBe(3);
    expect(upBody.report.columns.map((c: any) => c.type)).toEqual(['text', 'year', 'integer', 'decimal']);

    const preview = await (await t.request(`/datasets/${id}/versions/${upBody.version_id}/rows`, { cookie: produsen })).json();
    expect(preview.rows[0]).toEqual(['Sukamaju', 2024, 34, 0.85]);

    expect((await t.request(`/datasets/${id}/submit`, { method: 'POST', cookie: produsen })).status).toBe(200);
    // Producers cannot approve their own data.
    expect((await t.request(`/datasets/${id}/approve`, { method: 'POST', cookie: produsen, json: {} })).status).toBe(403);
    expect((await t.request(`/datasets/${id}/approve`, { method: 'POST', cookie: walidata, json: { note: 'Sesuai standar.' } })).status).toBe(200);

    const slug = (await t.db.prepare('SELECT slug FROM datasets WHERE id = ?').bind(id).first<any>()).slug;
    const pub = await (await t.request(`/v1/datasets/${slug}`)).json();
    expect(pub.data.row_count).toBe(3);
    const events = (await (await t.request(`/datasets/${id}`, { cookie: produsen })).json()).data.events.map((e: any) => e.action);
    expect(events).toEqual(['approved', 'submitted', 'uploaded', 'created']);
  });

  it('rejects invalid uploads with a report and stores nothing', async () => {
    const id = await createDraft();
    const res = await t.request(`/datasets/${id}/versions`, { method: 'POST', cookie: produsen, body: csvForm('a,b,b\n1,2,3\n4,5\n') });
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.report.errors.map((e: any) => e.code)).toEqual(expect.arrayContaining(['duplicate_header', 'ragged_rows']));
    const versions = await t.db.prepare('SELECT COUNT(*) AS n FROM dataset_versions WHERE dataset_id = ?').bind(id).first<number>('n');
    expect(Number(versions)).toBe(0);
    const binary = new FormData();
    binary.set('file', new File([new Uint8Array([0, 1, 2, 0, 0, 5]) as Uint8Array<ArrayBuffer>], 'x.csv'));
    expect((await t.request(`/datasets/${id}/versions`, { method: 'POST', cookie: produsen, body: binary })).status).toBe(415);
  });

  it('walidata can request revision; producer fixes and resubmits; a new upload replaces the pending one', async () => {
    const id = await createDraft();
    await t.request(`/datasets/${id}/versions`, { method: 'POST', cookie: produsen, body: csvForm(GOOD_CSV) });
    await t.request(`/datasets/${id}/submit`, { method: 'POST', cookie: produsen });
    expect((await t.request(`/datasets/${id}/revise`, { method: 'POST', cookie: walidata, json: { note: 'x' } })).status).toBe(422);
    expect((await t.request(`/datasets/${id}/revise`, { method: 'POST', cookie: walidata, json: { note: 'Tambahkan kolom keterangan satuan.' } })).status).toBe(200);
    const detail = (await (await t.request(`/datasets/${id}`, { cookie: produsen })).json()).data;
    expect(detail.status).toBe('revisi');
    expect(detail.review_note).toContain('satuan');
    await t.request(`/datasets/${id}/versions`, { method: 'POST', cookie: produsen, body: csvForm(GOOD_CSV.replace('34', '35')) });
    const versions = await t.db.prepare("SELECT version_no, status FROM dataset_versions WHERE dataset_id = ? ORDER BY version_no").bind(id).all<any>();
    expect(versions.results).toEqual([{ version_no: 1, status: 'rejected' }, { version_no: 2, status: 'pending' }]);
    const orphanChunks = await t.db.prepare("SELECT COUNT(*) AS n FROM dataset_chunks c JOIN dataset_versions v ON v.id = c.version_id WHERE v.dataset_id = ? AND v.status = 'rejected'").bind(id).first<number>('n');
    expect(Number(orphanChunks)).toBe(0);
    expect((await t.request(`/datasets/${id}/submit`, { method: 'POST', cookie: produsen })).status).toBe(200);
    expect((await t.request(`/datasets/${id}/versions`, { method: 'POST', cookie: produsen, body: csvForm(GOOD_CSV) })).status).toBe(409);
  });

  it('isolates producers by organization', async () => {
    const id = await createDraft(produsen);
    expect((await t.request(`/datasets/${id}`, { cookie: produsen2 })).status).toBe(403);
    expect((await t.request(`/datasets/${id}`, { method: 'PUT', cookie: produsen2, json: validDataset() })).status).toBe(403);
    const list = await (await t.request('/datasets', { cookie: produsen2 })).json();
    const org = await t.db.prepare("SELECT organization_id FROM users WHERE email = 'produsen2@satudata-demo.test'").first<number>('organization_id');
    const ids = await t.db.prepare('SELECT id FROM datasets WHERE organization_id = ?').bind(org).all<any>();
    expect(list.meta.total).toBe(ids.results.length);
    // organization_id in the body is ignored for producers.
    const other = await createDraft(produsen, { organization_id: 1 });
    const own = await t.db.prepare('SELECT d.organization_id = u.organization_id AS same FROM datasets d, users u WHERE d.id = ? AND u.email = ?').bind(other, 'produsen@satudata-demo.test').first<any>();
    expect(Number(own.same)).toBe(1);
  });

  it('validates metadata and refuses deleting published datasets', async () => {
    const bad = await t.request('/datasets', { method: 'POST', cookie: produsen, json: validDataset({ title: 'x', temporal_end: 2000, keywords: ' , ' }) });
    expect(bad.status).toBe(422);
    expect(Object.keys((await bad.json()).errors)).toEqual(expect.arrayContaining(['title', 'temporal_end', 'keywords']));
    const published = await t.db.prepare('SELECT id FROM datasets WHERE published_version_id IS NOT NULL').first<any>();
    expect((await t.request(`/datasets/${published.id}`, { method: 'DELETE', cookie: admin })).status).toBe(409);
    const draft = await createDraft();
    expect((await t.request(`/datasets/${draft}`, { method: 'DELETE', cookie: produsen })).status).toBe(200);
  });

  it('makes walidata unable to create datasets and producers unable to manage master data or users', async () => {
    expect((await t.request('/datasets', { method: 'POST', cookie: walidata, json: validDataset() })).status).toBe(403);
    expect((await t.request('/topics', { method: 'POST', cookie: produsen, json: { name: 'Baru', icon: 'folder' } })).status).toBe(403);
    expect((await t.request('/users', { cookie: walidata })).status).toBe(403);
    expect((await t.request('/activity-logs', { cookie: walidata })).status).toBe(403);
  });
});

describe('master data, users, dashboard', () => {
  it('lets admin manage topics/organizations with uniqueness and in-use protection', async () => {
    expect((await t.request('/topics', { method: 'POST', cookie: admin, json: { name: 'Pariwisata', icon: 'airplane' } })).status).toBe(201);
    expect((await t.request('/topics', { method: 'POST', cookie: admin, json: { name: 'Pariwisata', icon: 'airplane' } })).status).toBe(409);
    expect((await t.request('/topics/1', { method: 'DELETE', cookie: admin })).status).toBe(409);
    expect((await t.request('/organizations', { method: 'POST', cookie: admin, json: { name: 'Dinas Pariwisata Kabupaten Contoh', acronym: 'dispar' } })).status).toBe(201);
    expect((await t.request('/organizations', { method: 'POST', cookie: admin, json: { name: 'Dinas Lain', acronym: 'DISPAR' } })).status).toBe(409);
  });

  it('requires an organization for producer accounts', async () => {
    const body = { name: 'Produsen Baru', email: 'pb@satudata-demo.test', role: 'produsen', is_active: true, password: 'Rahasia123' };
    expect((await t.request('/users', { method: 'POST', cookie: admin, json: body })).status).toBe(422);
    expect((await t.request('/users', { method: 'POST', cookie: admin, json: { ...body, organization_id: 2 } })).status).toBe(201);
  });

  it('returns scoped dashboards', async () => {
    const all = await (await t.request('/dashboard', { cookie: walidata })).json();
    expect(all.counts.terbit).toBe(8);
    expect(all.counts.diajukan).toBe(2);
    const own = await (await t.request('/dashboard', { cookie: produsen2 })).json();
    expect(own.counts.terbit + own.counts.diajukan + own.counts.revisi + own.counts.draft).toBe(2);
  });
});
