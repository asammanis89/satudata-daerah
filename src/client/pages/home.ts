import '../styles/app.css';
import { api } from '../lib/api';
import { $, emptyState, formatDate, html, setHtml } from '../lib/dom';
import { mountPublic } from '../lib/layout';
import { number } from '../lib/ui';

mountPublic('home');

const [stats, topics] = await Promise.all([api('/v1/stats').catch(() => null), api('/v1/topics').catch(() => null)]);

if (stats) {
  const figures: [unknown, string][] = [
    [stats.totals.datasets, 'dataset terbit'],
    [stats.totals.organizations, 'produsen data'],
    [number(stats.totals.rows), 'baris data'],
    [number(stats.totals.downloads), 'unduhan'],
  ];
  setHtml($('#home-stats'), html`${figures.map(([v, l]) => html`<div><div class="figure-num">${v}</div><div class="figure-label">${l}</div></div>`)}`);
  const entry = (d: any, meta: unknown) => html`<li><a href="/data.html?slug=${d.slug}">${d.title}</a><div class="meta">${meta}</div></li>`;
  setHtml($('#home-recent'), html`${stats.recent.map((d: any) => entry(d, `${d.organization_acronym} · terbit ${formatDate(d.published_at)}`))}`);
  setHtml($('#home-popular'), html`${stats.popular.map((d: any) => entry(d, `${d.organization_acronym} · ${number(Number(d.download_count))} unduhan`))}`);
}

if (topics) {
  setHtml(
    $('#home-topics'),
    html`${topics.data.map((t: any) => html`<li><a href="/katalog.html?topic=${t.slug}"><span class="index-name">${t.name}</span><span class="index-count">${t.dataset_count}</span></a></li>`)}`,
  );
  const popular = [...topics.data].sort((a: any, b: any) => b.dataset_count - a.dataset_count).slice(0, 3);
  setHtml($('#search-hints'), html`Sering dicari: ${popular.map((t: any) => html`<a href="/katalog.html?topic=${t.slug}">${t.name}</a>`)}`);
} else {
  setHtml($('#home-topics'), html`<li>${emptyState('exclamation-triangle', 'Gagal memuat topik.')}</li>`);
}
