import { BarController, BarElement, CategoryScale, Chart, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip, Filler } from 'chart.js';
import { DATASET_STATUS_LABELS, FREQUENCY_LABELS, type DatasetStatus } from '../../shared/constants';
import type { Cell, ColumnInfo, Issue } from '../../shared/table';
import { formatDate, html, raw } from './dom';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, LineController, LineElement, PointElement, Tooltip, Legend, Filler);
Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";
Chart.defaults.color = '#5b6678';

export const statusBadge = (s: string) => html`<span class="badge badge-status badge-${s}">${DATASET_STATUS_LABELS[s as DatasetStatus] ?? s}</span>`;
const VERSION_LABELS: Record<string, string> = { pending: 'Menunggu', published: 'Terbit', superseded: 'Versi lama', rejected: 'Diganti / ditolak' };
export const versionBadge = (s: string) => html`<span class="badge badge-status badge-${s}">${VERSION_LABELS[s] ?? s}</span>`;
export const frequencyLabel = (f: string) => FREQUENCY_LABELS[f as keyof typeof FREQUENCY_LABELS] ?? f;
const TYPE_LABELS: Record<string, string> = { integer: 'bilangan bulat', decimal: 'desimal', year: 'tahun', date: 'tanggal', month: 'bulan', text: 'teks' };
export const typeBadge = (t: string) => html`<span class="type-badge" title="${TYPE_LABELS[t] ?? t}">${t}</span>`;
export const number = (n: unknown) => (typeof n === 'number' ? n.toLocaleString('id-ID') : n === null || n === undefined ? '—' : String(n));

export function statCard(icon: string, tone: string, value: unknown, label: string, col = 'col-6 col-xl-3') {
  return html`<div class="${col}"><div class="card stat-card h-100">
    <div class="stat-icon ${tone}"><i class="bi bi-${icon}" aria-hidden="true"></i></div>
    <div><div class="stat-value">${value ?? '—'}</div><div class="stat-label">${label}</div></div></div></div>`;
}

export function qualityBar(q: number) {
  return html`<div class="d-flex align-items-center gap-2"><div class="quality-bar flex-grow-1" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${q}" aria-label="Skor kualitas"><span style="width:${q}%"></span></div><span class="small fw-semibold">${q}</span></div>`;
}

export function datasetCard(d: any) {
  return html`<div class="col-md-6"><div class="card dataset-card h-100 position-relative"><div class="card-body">
    <div class="d-flex gap-2 mb-2 small"><span class="badge badge-role"><i class="bi bi-${d.topic_icon} me-1" aria-hidden="true"></i>${d.topic_name}</span><span class="text-muted">${d.organization_acronym}</span></div>
    <h3 class="h6 card-title"><a href="/data.html?slug=${d.slug}">${d.title}</a></h3>
    <p class="small text-muted mb-2">${String(d.description).slice(0, 140)}${String(d.description).length > 140 ? '…' : ''}</p>
    <div class="d-flex flex-wrap gap-3 small text-muted">
      <span><i class="bi bi-table me-1" aria-hidden="true"></i>${number(Number(d.row_count))} baris</span>
      <span><i class="bi bi-calendar3 me-1" aria-hidden="true"></i>${d.temporal_start === d.temporal_end ? d.temporal_start : `${d.temporal_start}–${d.temporal_end}`}</span>
      <span><i class="bi bi-download me-1" aria-hidden="true"></i>${number(Number(d.download_count))}</span>
    </div></div></div></div>`;
}

export function columnsTable(columns: ColumnInfo[]) {
  return html`<div class="table-responsive"><table class="table table-sm table-stack"><thead><tr><th>Kolom</th><th>Kunci API</th><th>Tipe</th><th>Sel kosong</th><th>Rentang</th></tr></thead>
    <tbody>${columns.map((c) => html`<tr><td data-label="Kolom">${c.name}</td><td data-label="Kunci" class="mono">${c.key}</td><td data-label="Tipe">${typeBadge(c.type)}</td><td data-label="Kosong">${c.nulls}</td>
      <td data-label="Rentang" class="small">${c.min !== undefined ? (c.type === 'year' ? html`${c.min} – ${c.max}` : html`${number(c.min)} – ${number(c.max)}`) : html`${c.distinct} nilai unik`}</td></tr>`)}</tbody></table></div>`;
}

export function previewTable(columns: { name: string; type?: string }[], rows: Cell[][]) {
  return html`<div class="table-responsive"><table class="table table-sm table-striped preview-table mb-0"><thead><tr>${columns.map((c) => html`<th>${c.name}</th>`)}</tr></thead>
    <tbody>${rows.map((r) => html`<tr>${r.map((v, i) => html`<td class="${['integer', 'decimal', 'year'].includes(columns[i]?.type ?? '') ? 'text-end' : ''}">${v === null ? html`<span class="text-muted">—</span>` : typeof v === 'number' && columns[i]?.type !== 'year' ? number(v) : v}</td>`)}</tr>`)}</tbody></table></div>`;
}

export function issueList(errors: Issue[], warnings: Issue[]) {
  if (!errors.length && !warnings.length) return html`<div class="alert alert-success small mb-0"><i class="bi bi-check-circle me-1" aria-hidden="true"></i>Tidak ada masalah ditemukan.</div>`;
  return html`${errors.length ? html`<div class="alert alert-danger small"><div class="fw-semibold mb-1">Galat (harus diperbaiki)</div><ul class="issue-list mb-0">${errors.map((e) => html`<li>${e.message}${e.rows?.length ? ` (baris ${e.rows.join(', ')}${(e.count ?? 0) > e.rows.length ? ', …' : ''})` : ''}</li>`)}</ul></div>` : raw('')}
    ${warnings.length ? html`<div class="alert alert-warning small mb-0"><div class="fw-semibold mb-1">Peringatan</div><ul class="issue-list mb-0">${warnings.map((w) => html`<li>${w.message}${w.rows?.length ? ` (baris ${w.rows.join(', ')})` : ''}</li>`)}</ul></div>` : raw('')}`;
}

export const dateText = (v: unknown) => (v ? formatDate(v) : '—');

let chart: Chart | null = null;
/** Draws an aggregated bar/line chart: group rows by `xIndex`, aggregate `yIndex` with sum/avg/count. */
export async function drawAggregate(canvas: HTMLCanvasElement, rows: Cell[][], xIndex: number, yIndex: number | null, agg: 'sum' | 'avg' | 'count', type: 'bar' | 'line', label: string) {
  await document.fonts.ready;
  const groups = new Map<string, number[]>();
  for (const r of rows) {
    const key = r[xIndex] === null ? '(kosong)' : String(r[xIndex]);
    const v = yIndex === null ? 1 : r[yIndex];
    if (!groups.has(key)) groups.set(key, []);
    if (typeof v === 'number') groups.get(key)!.push(v);
  }
  const labels = [...groups.keys()].sort((a, b) => (/^\d/.test(a) && /^\d/.test(b) ? a.localeCompare(b, 'id', { numeric: true }) : 0));
  const values = labels.map((k) => {
    const vs = groups.get(k)!;
    if (agg === 'count') return vs.length;
    const sum = vs.reduce((a, b) => a + b, 0);
    return agg === 'avg' ? (vs.length ? Math.round((sum / vs.length) * 100) / 100 : 0) : Math.round(sum * 100) / 100;
  });
  chart?.destroy();
  chart = new Chart(canvas, {
    type,
    data: { labels, datasets: [{ label, data: values, backgroundColor: type === 'bar' ? '#4338ca' : 'rgba(67,56,202,.12)', borderColor: '#4338ca', fill: type === 'line', tension: 0.3, borderRadius: 6, maxBarThickness: 40 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } },
  });
  return labels.map((l, i) => ({ label: l, value: values[i]! }));
}
