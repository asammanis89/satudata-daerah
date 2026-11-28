import '../styles/app.css';
import { Chart } from 'chart.js';
import { api } from '../lib/api';
import { $, emptyState, formatDate, html, setHtml } from '../lib/dom';
import { mountPublic } from '../lib/layout';
import { applyOverrides } from '../lib/site-overrides';
import { number, topicTone } from '../lib/ui';

// Saved banner photo/texts from this browser only (see site.ts); not awaited so the page renders immediately.
void applyOverrides();
mountPublic('home');

const [stats, topics] = await Promise.all([api('/v1/stats').catch(() => null), api('/v1/topics').catch(() => null)]);

if (stats) {
  const t = stats.totals;
  const kpis: [string, string, unknown, string, string][] = [
    ['blue', 'database-fill', t.datasets, 'Dataset terbit', `dalam ${t.topics} topik`],
    ['green', 'building-fill', t.organizations, 'Produsen data', 'perangkat daerah fiktif'],
    ['orange', 'table', number(t.rows), 'Baris data', 'siap diunduh'],
    ['purple', 'cloud-arrow-down-fill', number(t.downloads), 'Total unduhan', 'CSV, Excel, JSON'],
  ];
  setHtml(
    $('#home-stats'),
    html`${kpis.map(([tone, icon, v, l, sub]) => html`<div class="col-6 col-xl-3"><div class="kpi ${tone}">
      <div class="ico"><i class="bi bi-${icon}" aria-hidden="true"></i></div>
      <div><div class="val">${v}</div><div class="lbl">${l}</div><div class="sub">${sub}</div></div></div></div>`)}`,
  );
  setHtml(
    $('#home-recent'),
    html`${stats.recent.map((d: any) => html`<tr><td data-label="Dataset"><a class="cell-strong" href="/data.html?slug=${d.slug}">${d.title}</a></td>
      <td data-label="Produsen"><span class="badge-soft">${d.organization_acronym}</span></td><td data-label="Terbit" class="text-muted small text-nowrap">${formatDate(d.published_at)}</td></tr>`)}`,
  );
  const pop = stats.popular as any[];
  const short = (s: string) => (s.length > 34 ? `${s.slice(0, 32)}…` : s);
  await document.fonts.ready;
  new Chart($<HTMLCanvasElement>('#pop-chart')!, {
    type: 'bar',
    data: {
      labels: pop.map((d) => short(d.title)),
      datasets: [{ label: 'Unduhan', data: pop.map((d) => Number(d.download_count)), backgroundColor: ['#3b82f6', '#22c55e', '#f97316', '#64748b', '#ec4899'], borderRadius: 8, maxBarThickness: 26 }],
    },
    options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true }, y: { grid: { display: false } } } },
  });
  setHtml($('#pop-table'), html`<caption>Unduhan terbanyak</caption><tbody>${pop.map((d) => html`<tr><th>${d.title}</th><td>${d.download_count}</td></tr>`)}</tbody>`);
}

if (topics) {
  setHtml(
    $('#home-topics'),
    html`${topics.data.map((t: any) => html`<div class="col-6 col-md-4 col-lg-3"><a class="topic-tile" href="/katalog.html?topic=${t.slug}">
      <span class="ico ${topicTone(t.slug)}"><i class="bi bi-${t.icon}" aria-hidden="true"></i></span>
      <span><span class="name">${t.name}</span><span class="count">${t.dataset_count} dataset</span></span></a></div>`)}`,
  );
  const popular = [...topics.data].sort((a: any, b: any) => b.dataset_count - a.dataset_count).slice(0, 5);
  setHtml($('#search-hints'), html`${popular.map((t: any) => html`<a href="/katalog.html?topic=${t.slug}">${t.name}</a>`)}`);
} else {
  setHtml($('#home-topics'), html`<div class="col-12"><div class="card">${emptyState('exclamation-triangle', 'Gagal memuat topik.')}</div></div>`);
}
