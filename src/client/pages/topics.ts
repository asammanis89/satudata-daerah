import { crudPage } from '../lib/crud-page';
import { html } from '../lib/dom';
import { mountApp } from '../lib/layout';

const { user } = await mountApp('topics', ['admin', 'walidata']);
interface Topic { id: number; name: string; description: string | null; icon: string; dataset_count: number }

crudPage<Topic>({
  endpoint: '/topics',
  noun: 'topik',
  canWrite: user.role === 'admin',
  columns: 4,
  deleteName: (t) => t.name,
  row: (t, actions) => html`<tr>
    <td data-label="Topik"><span class="cell-strong">${t.name}</span><div class="small text-muted">${t.description ?? ''}</div></td>
    <td data-label="Ikon"><i class="bi bi-${t.icon} fs-5" aria-hidden="true"></i> <span class="mono small">${t.icon}</span></td>
    <td data-label="Dataset">${t.dataset_count}</td>
    <td class="text-end actions text-nowrap">${actions}</td></tr>`,
  fields: () => html`
    <div class="mb-3"><label class="form-label" for="name">Nama topik *</label><input class="form-control" id="name" name="name" required maxlength="80" /></div>
    <div class="mb-3"><label class="form-label" for="description">Keterangan</label><input class="form-control" id="description" name="description" maxlength="300" /></div>
    <div><label class="form-label" for="icon">Ikon (Bootstrap Icons) *</label><input class="form-control mono" id="icon" name="icon" required maxlength="40" value="folder" /></div>`,
}).load();
