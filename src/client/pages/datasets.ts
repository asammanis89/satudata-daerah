import { DATASET_STATUS_LABELS } from '../../shared/constants';
import { api } from '../lib/api';
import { $, emptyState, formatDateTime, html, loadingRows, options, pagination, setHtml } from '../lib/dom';
import { mountApp } from '../lib/layout';
import { number, statusBadge } from '../lib/ui';

const { user } = await mountApp('datasets');
if (user.role === 'walidata') $('#new-dataset')?.remove();
if (user.role === 'produsen') $('#list-sub')!.textContent = 'Dataset organisasi Anda.';
const form = $<HTMLFormElement>('#filters')!;
const rows = $('#rows')!;
const empty = $('#empty')!;
const pager = $('#pager')!;
setHtml($('#f-status'), options(Object.entries(DATASET_STATUS_LABELS).map(([value, label]) => ({ value, label })), new URLSearchParams(location.search).get('status') ?? '', 'Semua status'));
let page = 1;

async function load() {
  setHtml(rows, loadingRows(6, 5));
  setHtml(empty, html``);
  pager.replaceChildren();
  try {
    const q = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    const r = await api('/datasets', { query: { ...q, page } });
    setHtml(
      rows,
      html`${r.data.map(
        (d: any) => html`<tr>
          <td data-label="Dataset"><a class="cell-strong" href="/app/dataset.html?id=${d.id}">${d.title}</a><div class="small text-muted">${d.topic_name}</div></td>
          <td data-label="Produsen">${d.organization_acronym}</td>
          <td data-label="Status">${statusBadge(d.status)}${d.published_version_id && d.status !== 'terbit' ? html`<div class="small text-muted">versi lama tetap terbit</div>` : ''}</td>
          <td data-label="Versi">${d.latest_version ? `v${d.latest_version}` : '—'}</td>
          <td data-label="Unduhan">${number(Number(d.download_count))}</td>
          <td data-label="Diperbarui" class="small">${formatDateTime(d.updated_at)}</td></tr>`,
      )}`,
    );
    if (!r.data.length) setHtml(empty, emptyState('database', 'Belum ada dataset.', user.role === 'walidata' ? '' : 'Klik "Dataset Baru" untuk memulai.'));
    pager.append(pagination(r.meta, (p) => ((page = p), load())));
  } catch (error) {
    setHtml(rows, html``);
    setHtml(empty, emptyState('exclamation-triangle', 'Gagal memuat dataset.', (error as Error).message));
  }
}
let t: number | undefined;
form.addEventListener('input', () => {
  window.clearTimeout(t);
  t = window.setTimeout(() => ((page = 1), load()), 300);
});
form.addEventListener('submit', (e) => e.preventDefault());
load();
