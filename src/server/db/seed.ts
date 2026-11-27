import { analyzeTable, parseCsv, toCsv } from '../../shared/table';
import { hashPassword } from '../auth/password';
import { slugify, storeVersion } from '../services/datasets';
import { nowSql } from './migrations';
import type { Db } from './types';

/**
 * Synthetic open-data catalogue for a fictional regency ("Kabupaten Contoh"). All numbers are generated.
 * Every seeded dataset goes through the same CSV → analyzeTable → storeVersion pipeline as a real upload.
 */
export const DEMO_PASSWORD = 'Demo12345';
export const DEMO_ACCOUNTS = [
  { name: 'Admin Demo', email: 'admin@satudata-demo.test', role: 'admin', org: null },
  { name: 'Walidata Demo', email: 'walidata@satudata-demo.test', role: 'walidata', org: null },
  { name: 'Produsen Dinkes Demo', email: 'produsen@satudata-demo.test', role: 'produsen', org: 'DINKES' },
  { name: 'Produsen Disdik Demo', email: 'produsen2@satudata-demo.test', role: 'produsen', org: 'DISDIK' },
] as const;

export function isProtectedDemoAccount(demoMode: boolean, email: string | null | undefined): boolean {
  return demoMode && DEMO_ACCOUNTS.some((a) => a.email === email);
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEED_TOPICS: [string, string, string][] = [
  ['Kependudukan', 'Jumlah dan struktur penduduk.', 'people'],
  ['Kesehatan', 'Fasilitas, tenaga, dan kasus kesehatan.', 'heart-pulse'],
  ['Pendidikan', 'Partisipasi sekolah, guru, dan sarana.', 'mortarboard'],
  ['Ekonomi', 'UMKM, harga, dan kegiatan usaha.', 'graph-up-arrow'],
  ['Infrastruktur', 'Jalan, air bersih, dan sarana umum.', 'cone-striped'],
  ['Lingkungan Hidup', 'Sampah, curah hujan, dan kualitas lingkungan.', 'tree'],
  ['Sosial', 'Perlindungan dan bantuan sosial.', 'people-fill'],
  ['Pemerintahan', 'Pelayanan publik dan kinerja instansi.', 'bank'],
];

export const SEED_ORGS: [string, string, string][] = [
  ['DUKCAPIL', 'Dinas Kependudukan dan Pencatatan Sipil Kabupaten Contoh', 'Produsen data kependudukan (fiktif).'],
  ['DINKES', 'Dinas Kesehatan Kabupaten Contoh', 'Produsen data kesehatan (fiktif).'],
  ['DISDIK', 'Dinas Pendidikan Kabupaten Contoh', 'Produsen data pendidikan (fiktif).'],
  ['DPUPR', 'Dinas Pekerjaan Umum Kabupaten Contoh', 'Produsen data infrastruktur (fiktif).'],
  ['DLH', 'Dinas Lingkungan Hidup Kabupaten Contoh', 'Produsen data lingkungan (fiktif).'],
  ['BAPPEDA', 'Badan Perencanaan Pembangunan Daerah Kabupaten Contoh', 'Koordinator data dan perencanaan (fiktif).'],
];

const DISTRICTS = ['Sukamaju', 'Sukamakmur', 'Mekarsari', 'Harapan Jaya', 'Tanjung Sari', 'Bukit Indah', 'Karya Bakti', 'Sumber Rejeki'];
const YEARS = [2020, 2021, 2022, 2023, 2024, 2025];
const MONTHS = (() => {
  const out: string[] = [];
  for (const y of [2024, 2025]) for (let m = 1; m <= 12; m++) out.push(`${y}-${String(m).padStart(2, '0')}`);
  return out;
})();

interface SeedDataset {
  title: string;
  topic: string;
  org: string;
  description: string;
  keywords: string;
  frequency: string;
  unit: string | null;
  start: number;
  end: number;
  methodology: string | null;
  csv: (r: () => number, i: (a: number, b: number) => number) => string;
  state?: 'published' | 'submitted' | 'revision' | 'draft' | 'published_with_pending';
}

const DATASETS: SeedDataset[] = [
  {
    title: 'Jumlah Penduduk menurut Kecamatan dan Jenis Kelamin', topic: 'Kependudukan', org: 'DUKCAPIL',
    description: 'Jumlah penduduk per kecamatan dirinci menurut jenis kelamin, kondisi akhir tahun. Data sintetis untuk demo portal.',
    keywords: 'penduduk, kecamatan, jenis kelamin', frequency: 'tahunan', unit: 'jiwa', start: 2020, end: 2025,
    methodology: 'Rekapitulasi administrasi kependudukan per 31 Desember (simulasi).',
    csv: (_r, i) => toCsv(['Kecamatan', 'Tahun', 'Laki-laki', 'Perempuan', 'Total'], DISTRICTS.flatMap((d) => YEARS.map((y) => { const l = i(14000, 32000); const p = i(14000, 32000); return [d, y, l, p, l + p]; }))),
  },
  {
    title: 'Jumlah Fasilitas Kesehatan menurut Kecamatan', topic: 'Kesehatan', org: 'DINKES',
    description: 'Jumlah puskesmas, puskesmas pembantu, posyandu, dan klinik per kecamatan. Data sintetis untuk demo portal.',
    keywords: 'faskes, puskesmas, posyandu', frequency: 'tahunan', unit: 'unit', start: 2025, end: 2025, methodology: null,
    csv: (_r, i) => toCsv(['Kecamatan', 'Jenis Fasilitas', 'Jumlah'], DISTRICTS.flatMap((d) => ['Puskesmas', 'Puskesmas Pembantu', 'Posyandu', 'Klinik'].map((j) => [d, j, j === 'Puskesmas' ? i(1, 2) : j === 'Posyandu' ? i(18, 45) : i(2, 9)]))),
  },
  {
    title: 'Kasus Demam Berdarah Dengue per Bulan', topic: 'Kesehatan', org: 'DINKES',
    description: 'Jumlah kasus DBD yang dilaporkan fasilitas kesehatan per bulan. Data sintetis — tidak mencerminkan kondisi nyata.',
    keywords: 'dbd, dengue, kasus, bulanan', frequency: 'bulanan', unit: 'kasus', start: 2024, end: 2025,
    methodology: 'Agregasi laporan mingguan surveilans menjadi bulanan (simulasi).', state: 'published_with_pending',
    csv: (_r, i) => toCsv(['Bulan', 'Kasus', 'Meninggal'], MONTHS.map((m) => { const mo = Number(m.slice(5)); const peak = mo <= 4 || mo >= 11; return [m, peak ? i(40, 120) : i(5, 35), i(0, 2)]; })),
  },
  {
    title: 'Angka Partisipasi Sekolah menurut Jenjang', topic: 'Pendidikan', org: 'DISDIK',
    description: 'Angka Partisipasi Sekolah (APS) menurut kelompok umur/jenjang pendidikan. Data sintetis untuk demo portal.',
    keywords: 'aps, partisipasi sekolah, pendidikan', frequency: 'tahunan', unit: 'persen', start: 2020, end: 2025,
    methodology: 'Rasio penduduk usia sekolah yang bersekolah terhadap penduduk kelompok umur yang sama (simulasi).',
    // Indonesian decimal notation on purpose: shows the converter at work.
    csv: (r) => ['Tahun;Jenjang;APS', ...YEARS.flatMap((y) => ([['SD (7-12)', 98], ['SMP (13-15)', 92], ['SMA (16-18)', 74]] as [string, number][]).map(([j, base]) => `${y};${j};${(Number(base) + r() * 4).toFixed(2).replace('.', ',')}`))].join('\n'),
  },
  {
    title: 'Jumlah Sekolah dan Guru menurut Jenjang', topic: 'Pendidikan', org: 'DISDIK',
    description: 'Jumlah sekolah negeri/swasta dan guru per jenjang. Data sintetis untuk demo portal.',
    keywords: 'sekolah, guru, jenjang', frequency: 'tahunan', unit: 'unit / orang', start: 2025, end: 2025, methodology: null, state: 'submitted',
    csv: (_r, i) => toCsv(['Jenjang', 'Sekolah Negeri', 'Sekolah Swasta', 'Guru'], [['SD', i(180, 240), i(20, 60), i(1800, 2400)], ['SMP', i(40, 70), i(15, 40), i(900, 1300)], ['SMA/SMK', i(15, 30), i(10, 30), i(600, 900)]]),
  },
  {
    title: 'Panjang Jalan Kabupaten menurut Kondisi', topic: 'Infrastruktur', org: 'DPUPR',
    description: 'Panjang jalan kabupaten (km) menurut kondisi baik, sedang, rusak ringan, dan rusak berat. Data sintetis.',
    keywords: 'jalan, kondisi jalan, infrastruktur', frequency: 'tahunan', unit: 'km', start: 2020, end: 2025,
    methodology: 'Hasil survei kondisi jalan tahunan (simulasi).',
    csv: (r) => toCsv(['Tahun', 'Kondisi', 'Panjang (km)'], YEARS.flatMap((y, k) => ([['Baik', 420 + k * 18], ['Sedang', 210 - k * 6], ['Rusak Ringan', 120 - k * 5], ['Rusak Berat', 80 - k * 6]] as [string, number][]).map(([c, v]) => [y, c, Math.round((Number(v) + r() * 10) * 10) / 10]))),
  },
  {
    title: 'Cakupan Layanan Air Minum per Kecamatan', topic: 'Infrastruktur', org: 'DPUPR',
    description: 'Persentase rumah tangga dengan akses air minum layak per kecamatan. Data sintetis.',
    keywords: 'air minum, akses, sanitasi', frequency: 'tahunan', unit: 'persen', start: 2025, end: 2025, methodology: null, state: 'revision',
    csv: (r) => toCsv(['Kecamatan', 'Tahun', 'Akses Layak (%)'], DISTRICTS.map((d) => [d, 2025, Math.round((70 + r() * 25) * 10) / 10])),
  },
  {
    title: 'Volume Sampah Terangkut per Bulan', topic: 'Lingkungan Hidup', org: 'DLH',
    description: 'Volume sampah yang terangkut ke TPA per bulan (ton). Data sintetis untuk demo portal.',
    keywords: 'sampah, tpa, kebersihan', frequency: 'bulanan', unit: 'ton', start: 2024, end: 2025, methodology: null,
    csv: (r) => toCsv(['Bulan', 'Sampah Terangkut (ton)', 'Sampah Terolah (ton)'], MONTHS.map((m) => { const t = Math.round(2800 + r() * 600); return [m, t, Math.round(t * (0.12 + r() * 0.08))]; })),
  },
  {
    title: 'Curah Hujan Bulanan', topic: 'Lingkungan Hidup', org: 'DLH',
    description: 'Curah hujan bulanan (mm) dari stasiun pengamatan. Data sintetis — bukan data BMKG.',
    keywords: 'curah hujan, iklim', frequency: 'bulanan', unit: 'mm', start: 2024, end: 2025, methodology: null,
    csv: (r) => toCsv(['Bulan', 'Curah Hujan (mm)', 'Hari Hujan'], MONTHS.map((m) => { const mo = Number(m.slice(5)); const wet = mo <= 4 || mo >= 10; return [m, Math.round((wet ? 220 : 60) + r() * 140), Math.round((wet ? 16 : 6) + r() * 8)]; })),
  },
  {
    title: 'Jumlah UMKM menurut Sektor Usaha', topic: 'Ekonomi', org: 'BAPPEDA',
    description: 'Jumlah usaha mikro, kecil, dan menengah terdata per sektor. Data sintetis untuk demo portal.',
    keywords: 'umkm, usaha, ekonomi', frequency: 'tahunan', unit: 'unit usaha', start: 2022, end: 2025, methodology: null,
    csv: (_r, i) => toCsv(['Tahun', 'Sektor', 'Jumlah UMKM'], [2022, 2023, 2024, 2025].flatMap((y) => ['Kuliner', 'Perdagangan', 'Pertanian', 'Kerajinan', 'Jasa'].map((s) => [y, s, i(800, 4200)]))),
  },
  {
    title: 'Penerima Bantuan Sosial per Kecamatan', topic: 'Sosial', org: 'BAPPEDA',
    description: 'Jumlah keluarga penerima bantuan sosial per kecamatan. Data agregat sintetis — tidak memuat data individu.',
    keywords: 'bansos, keluarga penerima, sosial', frequency: 'semesteran', unit: 'keluarga', start: 2023, end: 2025, methodology: null,
    csv: (_r, i) => toCsv(['Kecamatan', 'Tahun', 'Keluarga Penerima'], DISTRICTS.flatMap((d) => [2023, 2024, 2025].map((y) => [d, y, i(600, 2400)]))),
  },
  {
    title: 'Indeks Kepuasan Masyarakat per Unit Layanan', topic: 'Pemerintahan', org: 'BAPPEDA',
    description: 'Nilai indeks kepuasan masyarakat (skala 0–100) per unit layanan. Data sintetis untuk demo portal.',
    keywords: 'ikm, kepuasan, pelayanan publik', frequency: 'tahunan', unit: 'indeks', start: 2023, end: 2025, methodology: null, state: 'draft',
    csv: (r) => toCsv(['Unit Layanan', 'Tahun', 'Nilai IKM'], ['Disdukcapil', 'RSUD', 'Puskesmas', 'DPMPTSP'].flatMap((u) => [2023, 2024, 2025].map((y) => [u, y, Math.round((76 + r() * 15) * 100) / 100]))),
  },
];

async function bulkInsert(db: Db, table: string, columns: string[], rows: unknown[][]) {
  const size = Math.max(1, Math.floor(256 / columns.length));
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size);
    await db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES ${chunk.map(() => `(${columns.map(() => '?').join(', ')})`).join(', ')}`).bind(...chunk.flat()).run();
  }
}

const WIPE_ORDER = ['activity_logs', 'sessions', 'rate_limits', 'dataset_events', 'dataset_chunks', 'dataset_versions', 'datasets', 'users', 'organizations', 'topics'];
export async function wipe(db: Db) {
  for (const table of WIPE_ORDER) await db.prepare(`DELETE FROM ${table}`).run();
}

export async function seed(db: Db, options: { datasets?: number } = {}) {
  const rand = mulberry32(20261128);
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const now = new Date();
  const stamp = nowSql(now);

  await bulkInsert(db, 'topics', ['slug', 'name', 'description', 'icon', 'created_at', 'updated_at'], SEED_TOPICS.map(([n, d, ic]) => [slugify(n), n, d, ic, stamp, stamp]));
  await bulkInsert(db, 'organizations', ['slug', 'name', 'acronym', 'description', 'created_at', 'updated_at'], SEED_ORGS.map(([a, n, d]) => [slugify(n), n, a, d, stamp, stamp]));
  const topicId = new Map((await db.prepare('SELECT id, name FROM topics').all<{ id: number; name: string }>()).results.map((t) => [t.name, Number(t.id)]));
  const orgId = new Map((await db.prepare('SELECT id, acronym FROM organizations').all<{ id: number; acronym: string }>()).results.map((o) => [o.acronym, Number(o.id)]));

  const hash = await hashPassword(DEMO_PASSWORD);
  await bulkInsert(
    db,
    'users',
    ['name', 'email', 'password_hash', 'role', 'organization_id', 'is_active', 'created_at', 'updated_at'],
    [
      ...DEMO_ACCOUNTS.map((a) => [a.name, a.email, hash, a.role, a.org ? orgId.get(a.org)! : null, 1, stamp, stamp]),
      ['Produsen PUPR', 'produsen.pupr@satudata-demo.test', hash, 'produsen', orgId.get('DPUPR')!, 1, stamp, stamp],
      ['Produsen DLH', 'produsen.dlh@satudata-demo.test', hash, 'produsen', orgId.get('DLH')!, 1, stamp, stamp],
      ['Produsen Bappeda', 'produsen.bappeda@satudata-demo.test', hash, 'produsen', orgId.get('BAPPEDA')!, 1, stamp, stamp],
      ['Produsen Dukcapil', 'produsen.dukcapil@satudata-demo.test', hash, 'produsen', orgId.get('DUKCAPIL')!, 1, stamp, stamp],
    ],
  );
  const walidata = Number((await db.prepare("SELECT id FROM users WHERE role = 'walidata'").first<{ id: number }>())!.id);
  const producers = new Map((await db.prepare("SELECT id, organization_id FROM users WHERE role = 'produsen'").all<{ id: number; organization_id: number }>()).results.map((u) => [Number(u.organization_id), Number(u.id)]));

  const list = DATASETS.slice(0, options.datasets ?? DATASETS.length);
  let published = 0;
  for (const [index, d] of list.entries()) {
    const org = orgId.get(d.org)!;
    const producer = producers.get(org) ?? null;
    const created = nowSql(new Date(now.getTime() - (list.length - index) * 9 * 86400000));
    const state = d.state ?? 'published';
    const status = state === 'published' || state === 'published_with_pending' ? 'terbit' : state === 'submitted' ? 'diajukan' : state === 'revision' ? 'revisi' : 'draft';
    const r = await db
      .prepare(
        `INSERT INTO datasets (slug, title, description, topic_id, organization_id, keywords, license, frequency, temporal_start, temporal_end,
           spatial_coverage, unit, source, methodology, status, review_note, download_count, view_count, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'CC-BY-4.0', ?, ?, ?, 'Kabupaten Contoh (fiktif)', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        slugify(d.title), d.title, d.description, topicId.get(d.topic)!, org, d.keywords, d.frequency, d.start, d.end, d.unit,
        `${d.org} Kabupaten Contoh (data sintetis)`, d.methodology, status,
        state === 'revision' ? 'Mohon lengkapi metodologi dan pastikan persentase memakai satu desimal (simulasi catatan walidata).' : null,
        state === 'draft' ? 0 : int(15, 900), state === 'draft' ? 0 : int(80, 4000), producer, created, created,
      )
      .run();
    const datasetId = Number(r.meta.last_row_id);
    await db.prepare("INSERT INTO dataset_events (dataset_id, user_id, action, note, created_at) VALUES (?, ?, 'created', NULL, ?)").bind(datasetId, producer, created).run();
    if (state === 'draft') continue;

    const report = analyzeTable(parseCsv(d.csv(rand, int)));
    if (report.errors.length) throw new Error(`Seed dataset "${d.title}" failed validation: ${report.errors[0]!.message}`);
    const { versionId } = await storeVersion(db, datasetId, report, { name: `${slugify(d.title)}.csv`, format: 'csv' }, producer);
    await db.prepare("INSERT INTO dataset_events (dataset_id, user_id, action, note, created_at) VALUES (?, ?, 'uploaded', 'Versi 1', ?)").bind(datasetId, producer, created).run();

    if (state === 'published' || state === 'published_with_pending') {
      await db.prepare("UPDATE dataset_versions SET status = 'published', reviewed_by = ?, reviewed_at = ? WHERE id = ?").bind(walidata, created, versionId).run();
      await db.prepare('UPDATE datasets SET published_version_id = ?, published_at = ? WHERE id = ?').bind(versionId, created, datasetId).run();
      await db.prepare("INSERT INTO dataset_events (dataset_id, user_id, action, note, created_at) VALUES (?, ?, 'approved', 'Metadata dan data sesuai standar (simulasi).', ?)").bind(datasetId, walidata, created).run();
      published++;
    }
    if (state === 'published_with_pending') {
      const next = analyzeTable(parseCsv(d.csv(rand, int)));
      await storeVersion(db, datasetId, next, { name: `${slugify(d.title)}-revisi.csv`, format: 'csv' }, producer);
      await db.prepare("UPDATE datasets SET status = 'diajukan' WHERE id = ?").bind(datasetId).run();
      await db.prepare("INSERT INTO dataset_events (dataset_id, user_id, action, note, created_at) VALUES (?, ?, 'submitted', 'Pembaruan data versi 2', ?)").bind(datasetId, producer, stamp).run();
    }
    if (state === 'submitted') {
      await db.prepare("INSERT INTO dataset_events (dataset_id, user_id, action, note, created_at) VALUES (?, ?, 'submitted', NULL, ?)").bind(datasetId, producer, stamp).run();
    }
    if (state === 'revision') {
      await db.prepare("INSERT INTO dataset_events (dataset_id, user_id, action, note, created_at) VALUES (?, ?, 'revision_requested', 'Mohon lengkapi metodologi.', ?)").bind(datasetId, walidata, stamp).run();
    }
  }
  return { topics: SEED_TOPICS.length, organizations: SEED_ORGS.length, datasets: list.length, published };
}
