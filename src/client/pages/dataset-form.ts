import { FREQUENCY_LABELS, LICENSE_LABELS } from '../../shared/constants';
import { api } from '../lib/api';
import { $, fillForm, formData, options, setHtml, showFormErrors, withLoading } from '../lib/dom';
import { flashNext, mountApp } from '../lib/layout';

const { user } = await mountApp('datasets', ['admin', 'produsen']);
const form = $<HTMLFormElement>('#dataset-form')!;
const id = Number(new URLSearchParams(location.search).get('id')) || null;

const [topics, orgs] = await Promise.all([api('/topics'), api('/organizations')]);
setHtml($('#topic_id'), options(topics.data.map((t: any) => ({ value: t.id, label: t.name })), undefined, 'Pilih topik'));
setHtml($('#organization_id'), options(orgs.data.map((o: any) => ({ value: o.id, label: `${o.acronym} — ${o.name}` })), undefined, 'Pilih produsen'));
setHtml($('#license'), options(Object.entries(LICENSE_LABELS).map(([value, label]) => ({ value, label })), 'CC-BY-4.0'));
setHtml($('#frequency'), options(Object.entries(FREQUENCY_LABELS).map(([value, label]) => ({ value, label })), 'tahunan'));
// Producers always publish under their own organization (the API enforces this too).
if (user.role === 'produsen') $('#org-field')!.hidden = true;

if (id) {
  const { data } = await api(`/datasets/${id}`);
  fillForm(form, data);
  $('#form-title')!.textContent = `Ubah metadata: ${data.title}`;
  $('#crumb')!.textContent = 'Ubah metadata';
  $<HTMLAnchorElement>('#cancel')!.href = `/app/dataset.html?id=${id}`;
} else {
  const year = new Date().getFullYear();
  fillForm(form, { temporal_start: year - 1, temporal_end: year });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  await withLoading($<HTMLButtonElement>('#save'), async () => {
    try {
      const body = formData(form);
      if (user.role === 'produsen') delete body.organization_id;
      const res = await api(id ? `/datasets/${id}` : '/datasets', { method: id ? 'PUT' : 'POST', body });
      flashNext(res.message);
      location.href = `/app/dataset.html?id=${id ?? res.id}`;
    } catch (error) {
      showFormErrors(form, error);
    }
  });
});
