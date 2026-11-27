import { BarController, BarElement, CategoryScale, Chart, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip, Filler } from 'chart.js';
import { DATASET_STATUS_LABELS, FREQUENCY_LABELS, type DatasetStatus } from '../../shared/constants';
import type { Cell, ColumnInfo, Issue } from '../../shared/table';
import { formatDate, html, raw } from './dom';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, LineController, LineElement, PointElement, Tooltip, Legend, Filler);
Chart.defaults.font.family = "'IBM Plex Sans', system-ui, sans-serif";
Chart.defaults.color = '#5a6474';
Chart.defaults.borderColor = '#e7e3d8';

export const statusBadge = (s: string) => html`<span class="badge badge-status badge-${s}">${DATASET_STATUS_LABELS[s as DatasetStatus] ?? s}</span>`;
const VERSION_LABELS: Record<string, string> = { pending: 'Menunggu', published: 'Terbit', superseded: 'Versi lama', rejected: 'Diganti / ditolak' };
export const versionBadge = (s: string) => html`<span class="badge badge-status badge-${s}">${VERSION_LABELS[s] ?? s}</span>`;
export const frequencyLabel = (f: string) => FREQUENCY_LABELS[f as keyof typeof FREQUENCY_LABELS] ?? f;
const TYPE_LABELS: Record<string, string> = { integer: 'bilangan bulat', decimal: 'desimal', year: 'tahun', date: 'tanggal', month: 'bulan', text: 'teks' };
export const typeBadge = (t: string) => html`<span class="type-badge" title="${TYPE_LABELS[t] ?? t}">${t}</span>`;
export const number = (n: unknown) => (typeof n === 'number' ? n.toLocaleString('id-ID') : n === null || n === undefined ? '—' : String(n));

/** Workspace figure: mono number under a rule. `icon`/`tone` are kept for call-site compatibility but not drawn. */
export function statCard(_icon: string, _tone: string, value: unknown, label: string, col = 'col-6 col-xl-3') {
  return html`<div class="${col}"><div class="card stat-card h-100">
    <div class="stat-value">${value ?? '—'}</div><div class="stat-label">${label}</div></div></div>`;
}

export function qualityBar(q: number) {
  return html`<div class="d-flex align-items-center gap-2"><div class="quality-bar flex-grow-1" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${q}" aria-label="Skor kualitas"><span style="width:${q}%"></span></div><span class="small fw-semibold">${q}</span></div>`;
}

const period = (d: any) => (d.temporal_start === d.temporal_end ? String(d.temporal_start) : `${d.temporal_start}–${d.temporal_end}`);

/** One catalogue entry, rendered as a row of the register (a ruled list, not a card grid). */
export function datasetRow(d: any) {
  const desc = String(d.description);
  return html`<li>
    <div class="kicker mb-1">${d.topic_name} · ${d.organization_acronym}</div>
    <h3><a href="/data.html?slug=${d.slug}">${d.title}</a></h3>
    <p>${desc.slice(0, 180)}${desc.length > 180 ? '…' : ''}</p>
    <div class="meta"><span>${number(Number(d.row_count))} baris</span><span>${period(d)}</span><span>${number(Number(d.download_count))} unduhan</span></div>
  </li>`;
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
    data: { labels, datasets: [{ label, data: values, backgroundColor: type === 'bar' ? '#1e40af' : 'rgba(30,64,175,.08)', borderColor: '#1e40af', fill: type === 'line', tension: 0, borderRadius: 0, pointRadius: 3, maxBarThickness: 40 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } },
  });
  return labels.map((l, i) => ({ label: l, value: values[i]! }));
}
