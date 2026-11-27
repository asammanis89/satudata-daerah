import { Modal } from 'bootstrap';
import { MAX_UPLOAD_BYTES } from '../../shared/constants';
import { analyzeTable, parseCsv, toCsv, type TableReport } from '../../shared/table';
import { api, ApiError } from '../lib/api';
import { $, clearFormErrors, confirmDialog, emptyState, formatDateTime, formData, html, raw, setHtml, showError, showFormErrors, toast, withLoading } from '../lib/dom';
import { flashNext, mountApp } from '../lib/layout';
import { columnsTable, issueList, number, previewTable, qualityBar, statusBadge, versionBadge } from '../lib/ui';

const { user } = await mountApp('datasets');
const id = Number(new URLSearchParams(location.search).get('id'));
const detail = $('#detail')!;
const modalEl = $('#action-modal')!;
const modal = new Modal(modalEl);
const actionForm = $<HTMLFormElement>('#action-form')!;
let submitAction: (() => Promise<void>) | null = null;
let staged: { csv: string; name: string; format: 'csv' | 'xlsx'; report: TableReport } | null = null;

const canEdit = user.role === 'admin' || user.role === 'produsen';
const canReview = user.role === 'admin' || user.role === 'walidata';
const EVENT_LABELS: Record<string, string> = {
  created: 'Dataset dibuat', metadata_updated: 'Metadata diubah', uploaded: 'Data diunggah', submitted: 'Diajukan untuk verifikasi',
  approved: 'Disetujui & diterbitkan', revision_requested: 'Diminta revisi',
};

async function load() {
  try {
    const { data } = await api(`/datasets/${id}`);
    render(data);
  } catch (error) {
    setHtml(detail, html`<div class="card">${emptyState('exclamation-triangle', (error as Error).message)}</div>`);
  }
}

function render(d: any) {
  document.title = `${d.title} · SatuData Daerah`;
  $('#crumb')!.textContent = d.title;
  const pending = d.versions.find((v: any) => v.status === 'pending');
  const published = d.versions.find((v: any) => v.status === 'published');
  setHtml(
    detail,
    html`<div class="d-flex flex-wrap justify-content-between gap-2 mb-3">
      <div><h1 class="h3 mb-1">${d.title}</h1><div class="small text-muted">${d.organization_name} · ${d.topic_name}</div></div>
      <div class="d-flex flex-wrap gap-2 align-items-start">
        ${statusBadge(d.status)}
        ${published ? html`<a class="btn btn-sm btn-outline-primary" href="/data.html?slug=${d.slug}"><i class="bi bi-box-arrow-up-right me-1" aria-hidden="true"></i>Lihat di portal</a>` : raw('')}
        ${canEdit ? html`<a class="btn btn-sm btn-outline-secondary" href="/app/dataset-form.html?id=${d.id}"><i class="bi bi-pencil me-1" aria-hidden="true"></i>Ubah metadata</a>` : raw('')}
        ${canEdit && !d.published_version_id ? html`<button class="btn btn-sm btn-outline-danger" id="delete"><i class="bi bi-trash me-1" aria-hidden="true"></i>Hapus</button>` : raw('')}
      </div>
    </div>
    ${d.status === 'revisi' && d.review_note ? html`<div class="alert alert-danger"><div class="fw-semibold"><i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i>Catatan revisi dari walidata</div>${d.review_note}</div>` : raw('')}
    ${d.status === 'diajukan' && published ? html`<div class="alert alert-info small">Versi v${published.version_no} tetap tampil di portal selama pembaruan diverifikasi.</div>` : raw('')}

    <div class="row g-3">
      <div class="col-lg-8">
        ${pending ? pendingCard(d, pending) : raw('')}
        ${canEdit && d.status !== 'diajukan' ? uploadCard() : raw('')}
        <div class="card mb-3"><div class="card-header">Riwayat versi</div>
          ${d.versions.length
            ? html`<div class="table-responsive"><table class="table table-sm table-stack mb-0"><thead><tr><th>Versi</th><th>Berkas</th><th>Baris</th><th>Kualitas</th><th>Status</th><th>Tanggal</th></tr></thead><tbody>
              ${d.versions.map((v: any) => html`<tr><td data-label="Versi">v${v.version_no}</td><td data-label="Berkas" class="small">${v.source_filename} <span class="text-muted">(${v.source_format})</span></td><td data-label="Baris">${number(Number(v.row_count))}</td><td data-label="Kualitas">${v.quality}</td><td data-label="Status">${versionBadge(v.status)}${v.note ? html`<div class="small text-muted">${v.note}</div>` : ''}</td><td data-label="Tanggal" class="small">${formatDateTime(v.created_at)}</td></tr>`)}
            </tbody></table></div>`
            : html`<div class="card-body">${emptyState('cloud-upload', 'Belum ada data.', canEdit ? 'Unggah berkas CSV atau Excel.' : '')}</div>`}
        </div>
      </div>
      <div class="col-lg-4">
        <div class="card mb-3"><div class="card-header">Kelengkapan metadata</div><div class="card-body">
          ${qualityBar(d.completeness.score)}
          ${d.completeness.missing.length ? html`<div class="small text-muted mt-2">Belum diisi: ${d.completeness.missing.join(', ')}</div>` : html`<div class="small text-success mt-2">Semua elemen terisi.</div>`}
          <div class="small text-muted mt-2">Minimal 75% untuk diajukan.</div>
        </div></div>
        <div class="card"><div class="card-header">Riwayat proses</div><div class="card-body"><ul class="timeline">
          ${d.events.map((e: any) => html`<li class="${e.action === 'approved' ? 'current' : ''}"><div class="small fw-semibold">${EVENT_LABELS[e.action] ?? e.action}</div><div class="small text-muted">${e.user_name ?? 'Sistem'} · ${formatDateTime(e.created_at)}</div>${e.note ? html`<div class="small">${e.note}</div>` : ''}</li>`)}
        </ul></div></div>
      </div>
    </div>`,
  );
  wire(d, pending);
}

function pendingCard(d: any, v: any) {
  const showSubmit = canEdit && ['draft', 'revisi'].includes(d.status);
  const showReview = canReview && d.status === 'diajukan';
  return html`<div class="card mb-3 border-primary"><div class="card-header d-flex justify-content-between align-items-center">
      <span>Versi v${v.version_no} — ${d.status === 'diajukan' ? 'menunggu verifikasi' : 'belum diajukan'}</span>${qualityBar(Number(v.quality))}</div>
    <div class="card-body">
      <div class="small text-muted mb-2">${v.source_filename} · ${number(Number(v.row_count))} baris · ${v.column_count} kolom · diunggah ${v.created_by_name ?? '—'}</div>
      ${issueList(v.report.errors, v.report.warnings)}
      <h3 class="h6 mt-3">Struktur kolom</h3>${columnsTable(v.columns)}
      <h3 class="h6 mt-3">Pratinjau</h3><div id="pending-preview">${emptyState('hourglass', 'Memuat…')}</div>
      <div class="d-flex flex-wrap gap-2 mt-3">
        ${showSubmit ? html`<button class="btn btn-primary" id="submit-review"><i class="bi bi-send me-1" aria-hidden="true"></i>Ajukan verifikasi</button>` : raw('')}
        ${showReview ? html`<button class="btn btn-success" id="approve"><i class="bi bi-patch-check me-1" aria-hidden="true"></i>Setujui &amp; terbitkan</button>
          <button class="btn btn-outline-danger" id="revise"><i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i>Minta revisi</button>` : raw('')}
      </div>
    </div></div>`;
}

function uploadCard() {
  return html`<div class="card mb-3"><div class="card-header">Unggah data (versi baru)</div><div class="card-body">
    <label class="dropzone d-block" id="dropzone" for="file">
      <i class="bi bi-cloud-arrow-up fs-2 d-block mb-1" aria-hidden="true"></i>
      <span class="fw-semibold">Pilih atau seret berkas CSV / Excel (.xlsx)</span>
      <span class="small text-muted d-block">Maks. 2 MB, 5.000 baris, 40 kolom. Baris pertama = judul kolom. Lembar pertama Excel yang dibaca.</span>
      <input type="file" id="file" class="visually-hidden" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
    </label>
    <div id="staged" class="mt-3"></div>
  </div></div>`;
}

/** Excel cells → CSV text (dates as YYYY-MM-DD) so the server always validates one format. */
async function xlsxToCsv(file: File): Promise<string> {
  const { readSheet } = await import('read-excel-file/browser');
  const data = await readSheet(file);
  const cell = (v: unknown) => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v));
  const grid = data.map((row) => row.map(cell));
  return toCsv(grid[0] ?? [], grid.slice(1));
}

async function stage(file: File) {
  const box = $('#staged')!;
  if (file.size > MAX_UPLOAD_BYTES) {
    setHtml(box, html`<div class="alert alert-danger small">Ukuran berkas maksimal 2 MB.</div>`);
    return;
  }
  try {
    const format = /\.xlsx$/i.test(file.name) ? 'xlsx' : 'csv';
    const csv = format === 'xlsx' ? await xlsxToCsv(file) : await file.text();
    const report = analyzeTable(parseCsv(csv));
    staged = { csv, name: file.name, format, report };
    setHtml(
      box,
      html`<div class="d-flex justify-content-between align-items-center mb-2"><span class="small"><strong>${file.name}</strong> · ${number(report.stats.rowCount)} baris · ${report.stats.columnCount} kolom</span>${report.errors.length ? raw('') : qualityBar(report.quality)}</div>
        ${issueList(report.errors, report.warnings)}
        ${report.errors.length ? raw('') : html`<h3 class="h6 mt-3">Tipe kolom terdeteksi</h3>${columnsTable(report.columns)}<h3 class="h6 mt-3">10 baris pertama (setelah dibersihkan)</h3>${previewTable(report.columns, report.rows.slice(0, 10))}`}
        <div class="d-flex gap-2 mt-3"><button class="btn btn-primary" id="upload" ${report.errors.length ? raw('disabled') : raw('')}><i class="bi bi-upload me-1" aria-hidden="true"></i>Simpan sebagai versi baru</button>
          <button class="btn btn-light" id="clear-staged">Batal</button></div>`,
    );
    $('#clear-staged')!.addEventListener('click', () => ((staged = null), setHtml(box, html``)));
    $('#upload')!.addEventListener('click', upload);
  } catch (error) {
    setHtml(box, html`<div class="alert alert-danger small">Berkas tidak dapat dibaca: ${(error as Error).message}</div>`);
  }
}

async function upload(e: Event) {
  if (!staged) return;
  await withLoading(e.currentTarget as HTMLButtonElement, async () => {
    try {
      const body = new FormData();
      body.set('file', new File([staged!.csv], staged!.name.replace(/\.xlsx$/i, '.csv'), { type: 'text/csv' }));
      body.set('source_format', staged!.format);
      body.set('original_name', staged!.name);
      const res = await api(`/datasets/${id}/versions`, { method: 'POST', body });
      toast(res.message);
      staged = null;
      await load();
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) toast(error.message, 'danger');
      else showError(error);
    }
  });
}

function wire(d: any, pending: any) {
  const input = $<HTMLInputElement>('#file');
  input?.addEventListener('change', () => input.files?.[0] && stage(input.files[0]));
  const zone = $('#dropzone');
  zone?.addEventListener('dragover', (e) => (e.preventDefault(), zone.classList.add('drag')));
  zone?.addEventListener('dragleave', () => zone.classList.remove('drag'));
  zone?.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('drag');
    const f = (e as DragEvent).dataTransfer?.files[0];
    if (f) stage(f);
  });
  if (pending) {
    api(`/datasets/${id}/versions/${pending.id}/rows`, { query: { limit: 10 } })
      .then((r) => setHtml($('#pending-preview'), previewTable(r.columns, r.rows)))
      .catch((error) => setHtml($('#pending-preview'), emptyState('exclamation-triangle', error.message)));
  }
  $('#submit-review')?.addEventListener('click', async (e) => {
    await withLoading(e.currentTarget as HTMLButtonElement, async () => {
      try {
        toast((await api(`/datasets/${id}/submit`, { method: 'POST' })).message);
        await load();
      } catch (error) {
        showError(error);
      }
    });
  });
  $('#approve')?.addEventListener('click', () =>
    openAction('Setujui & terbitkan', html`<p class="small">Versi ini akan tampil di portal dan API publik.</p><label class="form-label" for="a-note">Catatan (opsional)</label><textarea class="form-control" id="a-note" name="note" rows="3" maxlength="2000"></textarea>`, 'btn-success', async () => {
      toast((await api(`/datasets/${id}/approve`, { method: 'POST', body: formData(actionForm) })).message);
    }),
  );
  $('#revise')?.addEventListener('click', () =>
    openAction('Minta revisi', html`<label class="form-label" for="a-note">Catatan untuk produsen *</label><textarea class="form-control" id="a-note" name="note" rows="4" maxlength="2000" placeholder="Jelaskan apa yang perlu diperbaiki"></textarea>`, 'btn-danger', async () => {
      toast((await api(`/datasets/${id}/revise`, { method: 'POST', body: formData(actionForm) })).message);
    }),
  );
  $('#delete')?.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Hapus dataset?', message: `"${d.title}" beserta semua versinya akan dihapus permanen.` }))) return;
    try {
      flashNext((await api(`/datasets/${id}`, { method: 'DELETE' })).message);
      location.href = '/app/datasets.html';
    } catch (error) {
      showError(error);
    }
  });
}

function openAction(title: string, fields: ReturnType<typeof html>, cls: string, run: () => Promise<void>) {
  $('#action-title')!.textContent = title;
  setHtml($('#action-fields'), fields);
  clearFormErrors(actionForm);
  $<HTMLButtonElement>('#action-submit')!.className = `btn ${cls}`;
  submitAction = async () => {
    await run();
    modal.hide();
    await load();
  };
  modal.show();
}

actionForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  await withLoading($<HTMLButtonElement>('#action-submit'), async () => {
    try {
      await submitAction?.();
    } catch (error) {
      showFormErrors(actionForm, error);
    }
  });
});

await load();
