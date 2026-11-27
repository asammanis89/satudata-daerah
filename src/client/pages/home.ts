import '../styles/app.css';
import { api } from '../lib/api';
import { $, emptyState, formatDate, html, setHtml } from '../lib/dom';
import { mountPublic } from '../lib/layout';
import { number, statCard } from '../lib/ui';

mountPublic('home');

const [stats, topics] = await Promise.all([api('/v1/stats').catch(() => null), api('/v1/topics').catch(() => null)]);

if (stats) {
  setHtml(
    $('#home-stats'),
    html`${statCard('database', 'navy', stats.totals.datasets, 'Dataset terbit')}
      ${statCard('building', 'saffron', stats.totals.organizations, 'Produsen data')}
      ${statCard('table', 'green', number(stats.totals.rows), 'Baris data')}
      ${statCard('download', 'red', number(stats.totals.downloads), 'Total unduhan')}`,
  );
  setHtml($('#home-recent'), html`${stats.recent.map((d: any) => html`<li class="list-group-item d-flex justify-content-between gap-2"><a href="/data.html?slug=${d.slug}">${d.title}</a><span class="small text-muted text-nowrap">${d.organization_acronym} · ${formatDate(d.published_at)}</span></li>`)}`);
  setHtml($('#home-popular'), html`${stats.popular.map((d: any) => html`<li class="list-group-item d-flex justify-content-between gap-2"><a href="/data.html?slug=${d.slug}">${d.title}</a><span class="small text-muted text-nowrap"><i class="bi bi-download me-1" aria-hidden="true"></i>${number(Number(d.download_count))}</span></li>`)}`);
}

if (topics) {
  setHtml(
    $('#home-topics'),
    html`${topics.data.map(
      (t: any) => html`<div class="col-6 col-md-4 col-lg-3"><a class="topic-tile" href="/katalog.html?topic=${t.slug}">
        <i class="bi bi-${t.icon}" aria-hidden="true"></i><span><span class="fw-semibold d-block">${t.name}</span><span class="small text-muted">${t.dataset_count} dataset</span></span></a></div>`,
    )}`,
  );
} else {
  setHtml($('#home-topics'), emptyState('exclamation-triangle', 'Gagal memuat topik.'));
}
