import '../styles/app.css';
import { LICENSE_LABELS } from '../../shared/constants';
import type { Cell, ColumnInfo } from '../../shared/table';
import { api } from '../lib/api';
import { $, emptyState, html, options, pagination, setHtml, showError, toast, withLoading } from '../lib/dom';
import { mountPublic } from '../lib/layout';
import { columnsTable, dateText, drawAggregate, frequencyLabel, number, previewTable, qualityBar } from '../lib/ui';

mountPublic('katalog');
const slug = new URLSearchParams(location.search).get('slug') ?? '';
const box = $('#dataset')!;
const PAGE = 25;

let d: any;
try {
  d = (await api(`/v1/datasets/${encodeURIComponent(slug)}`, { query: { view: 1 } })).data;
} catch (error) {
  setHtml(box, emptyState('database-x', (error as Error).message));
  throw error;
}
const columns: ColumnInfo[] = d.columns;
document.title = `${d.title} · SatuData Daerah`;
$('#crumb')!.textContent = d.title;
const origin = location.origin;

const period = d.temporal_start === d.temporal_end ? String(d.temporal_start) : `${d.temporal_start}–${d.temporal_end}`;
setHtml(
  box,
  html`<header class="doc-banner">
      <span class="topic-chip"><i class="bi bi-${d.topic_icon}" aria-hidden="true"></i>${d.topic_name}</span>
      <h1>${d.title}</h1>
      <p style="white-space: pre-wrap">${d.description}</p>
      <div class="facts"><span><i class="bi bi-building me-1" aria-hidden="true"></i>${d.organization_name}</span><span><i class="bi bi-calendar3 me-1" aria-hidden="true"></i>${period}</span>
        <span><i class="bi bi-table me-1" aria-hidden="true"></i>${number(Number(d.row_count))} baris</span><span><i class="bi bi-download me-1" aria-hidden="true"></i>${number(Number(d.download_count))} unduhan</span></div>
    </header>
    <div class="row g-4">
    <div class="col-lg-8">
      <section class="card mb-4" aria-labelledby="preview-title">
        <div class="card-header d-flex justify-content-between align-items-center"><h2 class="h6 mb-0" id="preview-title"><i class="bi bi-table text-primary me-2" aria-hidden="true"></i>Pratinjau data</h2><span class="badge-soft">${number(Number(d.row_count))} baris · ${d.column_count} kolom</span></div>
        <div id="preview"></div><div id="preview-pager" class="p-2"></div>
      </section>

      <section class="card card-body mb-4" aria-labelledby="chart-title">
        <h2 class="h6 mb-3" id="chart-title"><i class="bi bi-bar-chart-fill text-primary me-2" aria-hidden="true"></i>Grafik cepat</h2>
        <form id="chart-form" class="row g-2 align-items-end mb-3">
          <div class="col-md-3"><label class="form-label small" for="c-x">Kelompokkan menurut</label><select class="form-select form-select-sm" id="c-x"></select></div>
          <div class="col-md-3"><label class="form-label small" for="c-y">Nilai</label><select class="form-select form-select-sm" id="c-y"></select></div>
          <div class="col-md-3"><label class="form-label small" for="c-agg">Agregasi</label><select class="form-select form-select-sm" id="c-agg"><option value="sum">Jumlah</option><option value="avg">Rata-rata</option><option value="count">Banyak baris</option></select></div>
          <div class="col-md-3"><label class="form-label small" for="c-type">Jenis</label><select class="form-select form-select-sm" id="c-type"><option value="bar">Batang</option><option value="line">Garis</option></select></div>
        </form>
        <div class="chart-box" style="height:300px"><canvas id="chart" role="img" aria-label="Grafik dataset"></canvas></div>
        <table class="visually-hidden" id="chart-table"></table>
      </section>

      <section class="card card-body" aria-labelledby="cols-title"><h2 class="h6 mb-3" id="cols-title"><i class="bi bi-list-columns-reverse text-primary me-2" aria-hidden="true"></i>Struktur kolom</h2>${columnsTable(columns)}</section>
    </div>

    <aside class="col-lg-4">
      <div class="card card-body mb-3">
        <h2 class="h6 mb-3"><i class="bi bi-cloud-arrow-down-fill text-primary me-2" aria-hidden="true"></i>Unduh data</h2>
        <div class="d-grid gap-2">
          <a class="btn btn-primary" href="/api/v1/datasets/${d.slug}/download?format=csv"><i class="bi bi-filetype-csv me-2" aria-hidden="true"></i>CSV</a>
          <button class="btn btn-outline-primary" id="dl-xlsx"><i class="bi bi-file-earmark-excel me-2" aria-hidden="true"></i>Excel (XLSX)</button>
          <a class="btn btn-outline-primary" href="/api/v1/datasets/${d.slug}/download?format=json"><i class="bi bi-filetype-json me-2" aria-hidden="true"></i>JSON</a>
        </div>
        <p class="small text-muted mt-2 mb-0">Lisensi: ${LICENSE_LABELS[d.license as keyof typeof LICENSE_LABELS] ?? d.license}. Cantumkan sumber saat menggunakan data.</p>
      </div>
      <div class="card card-body mb-3">
        <h2 class="h6 mb-3"><i class="bi bi-info-circle-fill text-primary me-2" aria-hidden="true"></i>Metadata</h2>
        <table class="meta-table"><tbody>
        ${[
          ['Produsen', d.organization_name], ['Topik', d.topic_name], ['Cakupan waktu', period],
          ['Cakupan wilayah', d.spatial_coverage], ['Satuan', d.unit ?? '—'], ['Frekuensi', frequencyLabel(d.frequency)], ['Sumber', d.source],
          ['Versi', `v${d.version_no}`], ['Terbit', dateText(d.published_at)], ['Kata kunci', d.keywords], ['Dilihat / diunduh', `${number(Number(d.view_count))} / ${number(Number(d.download_count))}`],
        ].map(([k, v]) => html`<tr><th scope="row">${k}</th><td>${v}</td></tr>`)}
        <tr><th scope="row">Skor kualitas</th><td>${qualityBar(Number(d.quality))}</td></tr>
        ${d.methodology ? html`<tr><th scope="row">Metodologi</th><td>${d.methodology}</td></tr>` : ''}
        </tbody></table>
      </div>
      <div class="card card-body mb-3">
        <details class="dev-access">
          <summary><i class="bi bi-plug-fill text-primary me-2" aria-hidden="true"></i>Untuk pengembang aplikasi</summary>
          <p class="small text-muted mt-2">Tidak perlu dibaca kalau Anda hanya ingin mengunduh. Bagian ini untuk programmer yang ingin aplikasinya membaca data ini secara otomatis.</p>
          <pre class="code-block mb-2"><code>GET ${origin}/api/v1/datasets/${d.slug}/data?limit=100&amp;offset=0</code></pre>
          <a class="small" href="/api.html">Panduan lengkap untuk pengembang</a>
        </details>
      </div>
      <div class="card card-body mb-3">
        <h2 class="h6 mb-3"><i class="bi bi-clock-history text-primary me-2" aria-hidden="true"></i>Riwayat versi</h2>
        <ul class="list-unstyled mb-0 d-grid gap-2">
        ${d.versions.map((v: any) => html`<li class="d-flex justify-content-between small"><span class="num">v${v.version_no} · ${number(Number(v.row_count))} baris</span><span class="text-muted">${dateText(v.published_at)}${v.status === 'published' ? ' · aktif' : ''}</span></li>`)}
        </ul>
      </div>
    </aside>
  </div>`,
);

// ---- Preview (paged through the public API)
async function showPage(offset: number) {
  try {
    const r = await api(`/v1/datasets/${d.slug}/data`, { query: { limit: PAGE, offset } });
    setHtml($('#preview'), previewTable(columns, r.data.map((row: any) => columns.map((c) => row[c.key]))));
    const pager = $('#preview-pager')!;
    pager.replaceChildren(pagination({ page: offset / PAGE + 1, last_page: Math.max(1, Math.ceil(r.meta.total / PAGE)), total: r.meta.total, per_page: PAGE }, (p) => showPage((p - 1) * PAGE)));
  } catch (error) {
    setHtml($('#preview'), emptyState('exclamation-triangle', (error as Error).message));
  }
}
showPage(0);

// ---- Chart builder (all rows, ≤ 5,000, fetched in pages of 1,000)
let allRows: Cell[][] | null = null;
async function rowsForChart(): Promise<Cell[][]> {
  if (allRows) return allRows;
  const out: Cell[][] = [];
  for (let offset = 0; offset < Number(d.row_count); offset += 1000) {
    const r = await api(`/v1/datasets/${d.slug}/data`, { query: { limit: 1000, offset } });
    out.push(...r.data.map((row: any) => columns.map((c) => row[c.key])));
  }
  return (allRows = out);
}
const xCols = columns.map((c, i) => ({ c, i })).filter(({ c }) => ['text', 'year', 'month', 'date'].includes(c.type));
const yCols = columns.map((c, i) => ({ c, i })).filter(({ c }) => ['integer', 'decimal'].includes(c.type));
setHtml($('#c-x'), options(xCols.map(({ c, i }) => ({ value: i, label: c.name }))));
setHtml($('#c-y'), options([...yCols.map(({ c, i }) => ({ value: i, label: c.name })), { value: -1, label: '(banyak baris)' }]));
if (yCols.length) {
  const y = yCols[yCols.length - 1]!;
  $<HTMLSelectElement>('#c-y')!.value = String(y.i);
  // Summing rates/percentages is meaningless: decimals default to the average.
  if (y.c.type === 'decimal') $<HTMLSelectElement>('#c-agg')!.value = 'avg';
}

async function redraw() {
  if (!xCols.length) return;
  const x = Number($<HTMLSelectElement>('#c-x')!.value);
  const yRaw = Number($<HTMLSelectElement>('#c-y')!.value);
  const agg = yRaw < 0 ? 'count' : ($<HTMLSelectElement>('#c-agg')!.value as 'sum' | 'avg' | 'count');
  const type = $<HTMLSelectElement>('#c-type')!.value as 'bar' | 'line';
  const points = await drawAggregate($<HTMLCanvasElement>('#chart')!, await rowsForChart(), x, yRaw < 0 ? null : yRaw, agg, type, yRaw < 0 ? 'Banyak baris' : columns[yRaw]!.name);
  setHtml($('#chart-table'), html`<caption>Data grafik</caption><tbody>${points.map((p) => html`<tr><th>${p.label}</th><td>${p.value}</td></tr>`)}</tbody>`);
}
$('#chart-form')!.addEventListener('change', redraw);
redraw().catch(showError);

// ---- XLSX download: rows from the counted JSON download, workbook built in the browser
$('#dl-xlsx')!.addEventListener('click', async (e) => {
  await withLoading(e.currentTarget as HTMLButtonElement, async () => {
    try {
      const r = await api(`/v1/datasets/${d.slug}/download`, { query: { format: 'json' } });
      const { default: writeXlsxFile } = await import('write-excel-file/browser');
      const header = r.columns.map((c: any) => ({ value: c.name, fontWeight: 'bold' as const, backgroundColor: '#EEF2FF' }));
      const body = r.data.map((row: any) => r.columns.map((c: any) => ({ value: row[c.key] ?? undefined })));
      const meta = [[{ value: `${d.title} — ${d.organization_name}. Lisensi ${d.license}. Data sintetis (demo portofolio).`, span: r.columns.length }]];
      await writeXlsxFile([...meta, header, ...body] as any, { sheet: 'Data', stickyRowsCount: 2 }).toFile(`${d.slug}-v${d.version_no}.xlsx`);
      toast('Excel diunduh.');
    } catch (error) {
      showError(error);
    }
  });
});
