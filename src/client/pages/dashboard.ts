import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from 'chart.js';
import { api } from '../lib/api';
import { $, confirmDialog, emptyState, formatDateTime, html, raw, setHtml, showError, withLoading } from '../lib/dom';
import { mountApp } from '../lib/layout';
import { number, qualityBar, statCard, statusBadge } from '../lib/ui';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);
const { user } = await mountApp('dashboard');
const body = $('#dash-body')!;

try {
  const d = await api('/dashboard');
  const producer = user.role === 'produsen';
  $('#dash-sub')!.textContent = producer ? 'Status dataset organisasi Anda.' : 'Antrean verifikasi dan ringkasan katalog.';
  setHtml(
    body,
    html`<div class="row g-3 mb-3">
        ${statCard('hourglass-split', 'saffron', d.counts.diajukan, 'Menunggu verifikasi')}
        ${statCard('arrow-counterclockwise', 'red', d.counts.revisi, 'Perlu revisi')}
        ${statCard('pencil-square', 'navy', d.counts.draft, 'Draf')}
        ${statCard('globe2', 'green', d.counts.terbit, 'Terbit')}
      </div>
      <div class="row g-3 mb-3">
        <div class="col-lg-7"><div class="card h-100"><div class="card-header">${producer ? 'Perlu tindakan' : 'Antrean verifikasi'}</div>
          ${d.queue.length
            ? html`<ul class="list-group list-group-flush">${d.queue.map(
                (q: any) => html`<li class="list-group-item d-flex flex-wrap justify-content-between gap-2">
                  <span><a class="cell-strong" href="/app/dataset.html?id=${q.id}">${q.title}</a><span class="small text-muted d-block">${q.organization_acronym} · ${formatDateTime(q.updated_at)}</span></span>
                  <span class="text-end">${statusBadge(q.status)}${q.pending_quality !== null && q.pending_quality !== undefined ? html`<span class="small text-muted d-block">kualitas ${q.pending_quality}</span>` : raw('')}</span></li>`,
              )}</ul>`
            : html`<div class="card-body">${emptyState('check2-all', 'Tidak ada antrean.')}</div>`}
        </div></div>
        <div class="col-lg-5"><div class="card h-100"><div class="card-header">Dataset terbit per topik</div><div class="card-body">
          <div class="chart-box" style="height:260px"><canvas id="topic-chart" role="img" aria-label="Dataset per topik"></canvas></div>
          <table class="visually-hidden"><caption>Dataset per topik</caption><tbody>${d.by_topic.map((t: any) => html`<tr><th>${t.label}</th><td>${t.total}</td></tr>`)}</tbody></table>
        </div></div></div>
      </div>
      <div class="row g-3">
        <div class="col-lg-6"><div class="card h-100"><div class="card-header">Kualitas data terendah (terbit)</div><ul class="list-group list-group-flush">
          ${d.low_quality.map((q: any) => html`<li class="list-group-item"><a href="/app/dataset.html?id=${q.id}" class="small">${q.title}</a>${qualityBar(Number(q.quality))}</li>`)}
        </ul></div></div>
        <div class="col-lg-6"><div class="card h-100"><div class="card-body d-flex gap-4 align-items-center">
          <div><div class="stat-value">${number(d.views)}</div><div class="stat-label">Total dilihat</div></div>
          <div><div class="stat-value">${number(d.downloads)}</div><div class="stat-label">Total diunduh</div></div>
          ${user.role === 'admin' ? html`<button class="btn btn-outline-secondary btn-sm ms-auto" id="demo-reset"><i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i>Pulihkan data demo</button>` : raw('')}
        </div></div></div>
      </div>`,
  );
  await document.fonts.ready;
  new Chart($<HTMLCanvasElement>('#topic-chart')!, {
    type: 'bar',
    data: { labels: d.by_topic.map((t: any) => t.label), datasets: [{ data: d.by_topic.map((t: any) => t.total), backgroundColor: ['#3b82f6', '#22c55e', '#f97316', '#8b5cf6', '#ec4899', '#14b8a6', '#eab308', '#0ea5e9'], borderRadius: 8 }] },
    options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { precision: 0 } } } },
  });
  $('#demo-reset')?.addEventListener('click', async (e) => {
    if (!(await confirmDialog({ title: 'Pulihkan data demo?', message: 'Semua dataset, unggahan, akun baru, dan log dihapus lalu data sintetis awal dibuat ulang.', confirmText: 'Pulihkan' }))) return;
    await withLoading(e.currentTarget as HTMLButtonElement, async () => {
      try {
        await api('/setup/demo-reset', { method: 'POST' });
        location.href = '/masuk.html?logout=1';
      } catch (error) {
        showError(error);
      }
    });
  });
} catch (error) {
  setHtml(body, html`<div class="card">${emptyState('exclamation-triangle', 'Gagal memuat dasbor.', (error as Error).message)}</div>`);
}
