import '../styles/app.css';
import { $, html, setHtml } from '../lib/dom';
import { mountPublic } from '../lib/layout';

mountPublic('api');
const base = `${location.origin}/api/v1`;
const example = 'angka-partisipasi-sekolah-menurut-jenjang';

const endpoints: [string, string, string, string][] = [
  ['GET', '/datasets', 'Daftar dataset terbit. Parameter: q, topic, organization, sort (newest|popular|title), page, per_page (≤ 100).', `${base}/datasets?q=penduduk&per_page=5`],
  ['GET', '/datasets/{slug}', 'Metadata lengkap, struktur kolom (kunci, tipe, rentang), riwayat versi.', `${base}/datasets/${example}`],
  ['GET', '/datasets/{slug}/data', 'Baris data sebagai objek JSON. Parameter: limit (≤ 1000), offset.', `${base}/datasets/${example}/data?limit=5`],
  ['GET', '/datasets/{slug}/download', 'Unduhan penuh. Parameter: format=csv (default) atau json. Menambah hitungan unduhan.', `${base}/datasets/${example}/download?format=csv`],
  ['GET', '/topics', 'Daftar topik beserta jumlah dataset.', `${base}/topics`],
  ['GET', '/organizations', 'Daftar produsen data beserta jumlah dataset.', `${base}/organizations`],
  ['GET', '/stats', 'Ringkasan portal: jumlah dataset, baris, unduhan, terbaru, terpopuler.', `${base}/stats`],
];

setHtml(
  $('#api-docs'),
  html`<div class="card mb-4"><div class="card-body">
      <h2 class="h5">Contoh</h2>
      <pre class="code-block"><code>curl "${base}/datasets/${example}/data?limit=3"

// JavaScript
const res = await fetch("${base}/datasets/${example}/data?limit=100");
const { columns, data, meta } = await res.json();

# Python
import json, urllib.request
rows = json.load(urllib.request.urlopen("${base}/datasets/${example}/data?limit=100"))["data"]</code></pre>
      <p class="small text-muted mb-0">Nilai sudah bertipe: angka sebagai number, tanggal sebagai <code>YYYY-MM-DD</code>, sel kosong sebagai <code>null</code>.
      Galat dikembalikan sebagai <code>{"message": "…"}</code> dengan status 4xx.</p>
    </div></div>
    <div class="card"><div class="table-responsive"><table class="table table-stack mb-0">
      <thead><tr><th>Metode</th><th>Endpoint</th><th>Keterangan</th><th>Coba</th></tr></thead>
      <tbody>${endpoints.map(([m, path, desc, url]) => html`<tr><td data-label="Metode"><span class="badge badge-role">${m}</span></td><td data-label="Endpoint" class="mono">/api/v1${path}</td><td data-label="Keterangan" class="small">${desc}</td><td data-label="Coba"><a class="btn btn-sm btn-light" href="${url}" target="_blank" rel="noopener">Buka</a></td></tr>`)}</tbody>
    </table></div></div>`,
);
