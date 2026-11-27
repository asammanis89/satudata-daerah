import { crudPage } from '../lib/crud-page';
import { html } from '../lib/dom';
import { mountApp } from '../lib/layout';

const { user } = await mountApp('organizations', ['admin', 'walidata']);
interface Org { id: number; name: string; acronym: string; description: string | null; dataset_count: number; user_count: number }

crudPage<Org>({
  endpoint: '/organizations',
  noun: 'produsen data',
  canWrite: user.role === 'admin',
  columns: 5,
  deleteName: (o) => o.name,
  row: (o, actions) => html`<tr>
    <td data-label="Singkatan"><span class="mono">${o.acronym}</span></td>
    <td data-label="Nama"><span class="cell-strong">${o.name}</span><div class="small text-muted">${o.description ?? ''}</div></td>
    <td data-label="Dataset">${o.dataset_count}</td>
    <td data-label="Akun">${o.user_count}</td>
    <td class="text-end actions text-nowrap">${actions}</td></tr>`,
  fields: () => html`
    <div class="mb-3"><label class="form-label" for="name">Nama organisasi *</label><input class="form-control" id="name" name="name" required maxlength="150" /></div>
    <div class="mb-3"><label class="form-label" for="acronym">Singkatan *</label><input class="form-control mono text-uppercase" id="acronym" name="acronym" required maxlength="15" /></div>
    <div><label class="form-label" for="description">Keterangan</label><textarea class="form-control" id="description" name="description" rows="2" maxlength="500"></textarea></div>`,
}).load();
