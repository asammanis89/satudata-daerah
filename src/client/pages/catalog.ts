import '../styles/app.css';
import { api } from '../lib/api';
import { $, emptyState, html, options, pagination, setHtml } from '../lib/dom';
import { mountPublic } from '../lib/layout';
import { datasetRow } from '../lib/ui';

mountPublic('katalog');
const form = $<HTMLFormElement>('#filters')!;
const results = $('#results')!;
const pager = $('#pager')!;

const [topics, orgs] = await Promise.all([api('/v1/topics'), api('/v1/organizations')]);
setHtml($('#f-topic'), options(topics.data.map((t: any) => ({ value: t.slug, label: `${t.name} (${t.dataset_count})` })), undefined, 'Semua topik'));
setHtml($('#f-org'), options(orgs.data.map((o: any) => ({ value: o.slug, label: `${o.acronym} (${o.dataset_count})` })), undefined, 'Semua produsen'));

const current = () => Object.fromEntries([...new URLSearchParams(location.search).entries()].filter(([, v]) => v));
function fill() {
  const f = current();
  for (const el of Array.from(form.elements) as HTMLInputElement[]) if (el.name) el.value = f[el.name] ?? (el.name === 'sort' ? 'newest' : '');
}
function push(next: Record<string, string>) {
  const p = new URLSearchParams(Object.entries(next).filter(([, v]) => v));
  history.replaceState(null, '', `${location.pathname}${p.toString() ? `?${p}` : ''}`);
  load();
}

let req = 0;
async function load() {
  const id = ++req;
  pager.replaceChildren();
  try {
    const r = await api('/v1/datasets', { query: { ...current(), per_page: 12 } });
    if (id !== req) return;
    const from = r.meta.total ? (r.meta.page - 1) * r.meta.per_page + 1 : 0;
    const to = Math.min(r.meta.total, r.meta.page * r.meta.per_page);
    $('#catalog-count')!.textContent = `${r.meta.total} dataset terverifikasi walidata, siap dipratinjau dan diunduh.`;
    $('#result-range')!.textContent = r.meta.total ? `Menampilkan ${from}–${to} dari ${r.meta.total} dataset` : 'Tidak ada hasil';
    setHtml(results, r.data.length ? html`${r.data.map(datasetRow)}` : html`<div class="col-12"><div class="card">${emptyState('search', 'Tidak ada dataset yang cocok.', 'Coba kata kunci lain atau hapus filter.')}</div></div>`);
    pager.append(pagination(r.meta, (p) => push({ ...current(), page: String(p) })));
  } catch (error) {
    setHtml(results, html`<div class="col-12"><div class="card">${emptyState('exclamation-triangle', 'Gagal memuat katalog.', (error as Error).message)}</div></div>`);
  }
}

let t: number | undefined;
form.addEventListener('input', (e) => {
  window.clearTimeout(t);
  const apply = () => push({ ...(Object.fromEntries(new FormData(form).entries()) as Record<string, string>), page: '' });
  if ((e.target as HTMLInputElement).name === 'q') t = window.setTimeout(apply, 350);
  else apply();
});
// The sort select lives in the result toolbar (form="filters"); its events do not bubble to the form.
$('#f-sort')!.addEventListener('change', () => form.dispatchEvent(new Event('input')));
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('reset', () => setTimeout(() => push({}), 0));
fill();
load();
