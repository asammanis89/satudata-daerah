"""Generates page shells (head + #page markup + module script). Run: python -I scripts/gen-pages.py"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SPINNER = '<div class="state-box"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Memuat…</span></div></div>'


def page(path, title, body, script, extra=""):
    target = ROOT / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(f"""<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="description" content="SatuData Daerah — demo portal data terbuka (proyek portofolio independen, data sintetis)." />
    <meta name="robots" content="noindex" />
    <title>{title} · SatuData Daerah</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  </head>
  <body>
    <div id="page" hidden>
{body}
    </div>{extra}
    <script type="module" src="/src/client/pages/{script}.ts"></script>
  </body>
</html>
""", encoding="utf-8")


page("index.html", "Beranda", f"""      <section class="hero"><div class="container">
        <span class="badge rounded-pill text-bg-light mb-3">Demo portofolio · data sintetis</span>
        <h1 class="mb-3">Data daerah yang terbuka, rapi, dan siap dipakai.</h1>
        <p class="lead mb-4">Temukan dataset sektoral "Kabupaten Contoh", lihat pratinjau dan grafik, unduh dalam CSV, Excel, atau JSON, atau akses lewat API.</p>
        <form class="hero-search" action="/katalog.html" role="search">
          <div class="input-group input-group-lg">
            <label class="visually-hidden" for="hero-q">Cari dataset</label>
            <input class="form-control" id="hero-q" name="q" placeholder="Cari dataset, mis. penduduk, sampah, sekolah" maxlength="100" />
            <button class="btn btn-accent" type="submit"><i class="bi bi-search me-1" aria-hidden="true"></i>Cari</button>
          </div>
        </form>
      </div></section>
      <div class="container hero-stats"><div class="row g-3" id="home-stats"></div></div>
      <section class="container py-5">
        <div class="d-flex justify-content-between align-items-end mb-3"><h2 class="h4 mb-0">Jelajahi menurut topik</h2><a href="/katalog.html">Semua dataset →</a></div>
        <div class="row g-3" id="home-topics">{SPINNER}</div>
      </section>
      <section class="container pb-5"><div class="row g-4">
        <div class="col-lg-6"><div class="card h-100"><div class="card-header">Baru terbit</div><ul class="list-group list-group-flush" id="home-recent"></ul></div></div>
        <div class="col-lg-6"><div class="card h-100"><div class="card-header">Paling banyak diunduh</div><ul class="list-group list-group-flush" id="home-popular"></ul></div></div>
      </div></section>""", "home")

page("katalog.html", "Katalog Data", f"""      <div class="container py-4">
        <div class="page-header"><div><h1>Katalog Data</h1><p class="lead-sm" id="catalog-count">Dataset yang telah diverifikasi walidata.</p></div></div>
        <div class="row g-4">
          <aside class="col-lg-3">
            <form id="filters" class="card" role="search"><div class="card-body">
              <div class="mb-3"><label class="form-label small" for="f-q">Kata kunci</label><input type="search" class="form-control" id="f-q" name="q" maxlength="100" /></div>
              <div class="mb-3"><label class="form-label small" for="f-topic">Topik</label><select class="form-select" id="f-topic" name="topic"></select></div>
              <div class="mb-3"><label class="form-label small" for="f-org">Produsen data</label><select class="form-select" id="f-org" name="organization"></select></div>
              <div class="mb-3"><label class="form-label small" for="f-sort">Urutkan</label><select class="form-select" id="f-sort" name="sort">
                <option value="newest">Terbaru</option><option value="popular">Terpopuler</option><option value="title">Judul A–Z</option></select></div>
              <button type="reset" class="btn btn-light w-100">Reset filter</button>
            </div></form>
          </aside>
          <div class="col-lg-9"><div class="row g-3" id="results">{SPINNER}</div><div id="pager" class="mt-3"></div></div>
        </div>
      </div>""", "catalog")

page("data.html", "Dataset", f"""      <div class="container py-4">
        <nav aria-label="breadcrumb"><ol class="breadcrumb small"><li class="breadcrumb-item"><a href="/katalog.html">Katalog</a></li><li class="breadcrumb-item active" aria-current="page" id="crumb">Dataset</li></ol></nav>
        <div id="dataset">{SPINNER}</div>
      </div>""", "dataset-public")

page("api.html", "API Data Terbuka", """      <div class="container py-4" style="max-width: 980px">
        <div class="page-header"><div><h1>API Data Terbuka</h1><p class="lead-sm">REST, JSON, tanpa autentikasi, CORS terbuka untuk GET. Hanya dataset yang sudah terbit.</p></div></div>
        <div class="alert alert-info small">Ini API demo portofolio. Tidak ada jaminan ketersediaan, dan datanya sintetis.</div>
        <div id="api-docs"></div>
      </div>""", "api-docs")

page("masuk.html", "Masuk", """      <div class="container py-5" style="max-width: 980px"><div class="row g-4 align-items-start">
        <div class="col-lg-6">
          <h1 class="h3 mb-1">Masuk ruang kerja data</h1>
          <p class="text-muted mb-4">Untuk produsen data, walidata, dan administrator. Portal dan API publik tidak memerlukan akun.</p>
          <div id="login-alert" class="alert d-none" role="alert"></div>
          <form id="login-form" class="card" novalidate><div class="card-body">
            <div class="mb-3"><label for="email" class="form-label">Email</label><input type="email" class="form-control form-control-lg" id="email" name="email" autocomplete="username" required maxlength="150" /></div>
            <div class="mb-3"><label for="password" class="form-label">Kata sandi</label>
              <div class="input-group"><input type="password" class="form-control form-control-lg" id="password" name="password" autocomplete="current-password" required maxlength="200" />
              <button class="btn btn-outline-secondary" type="button" id="toggle-password" aria-label="Tampilkan kata sandi"><i class="bi bi-eye" aria-hidden="true"></i></button></div></div>
            <button type="submit" class="btn btn-primary btn-lg w-100" id="login-submit">Masuk</button>
          </div></form>
        </div>
        <div class="col-lg-6">
          <div class="small fw-semibold text-muted mb-2">Akun demo (kata sandi: <code>Demo12345</code>)</div>
          <div class="d-grid gap-2">
            <button type="button" class="btn btn-light border demo-account" data-email="produsen@satudata-demo.test"><span class="fw-semibold d-block">Produsen Data (Dinkes)</span><span class="small text-muted">produsen@satudata-demo.test — kelola &amp; unggah dataset kesehatan</span></button>
            <button type="button" class="btn btn-light border demo-account" data-email="walidata@satudata-demo.test"><span class="fw-semibold d-block">Walidata</span><span class="small text-muted">walidata@satudata-demo.test — verifikasi &amp; terbitkan</span></button>
            <button type="button" class="btn btn-light border demo-account" data-email="admin@satudata-demo.test"><span class="fw-semibold d-block">Administrator</span><span class="small text-muted">admin@satudata-demo.test — semua fitur, topik, produsen, akun, log</span></button>
          </div>
        </div>
      </div></div>""", "login")

page("app/dashboard.html", "Dasbor", f"""      <div class="page-header"><div><h1>Dasbor</h1><p class="lead-sm" id="dash-sub">Ringkasan katalog dan antrean verifikasi.</p></div></div>
      <div id="dash-body">{SPINNER}</div>""", "dashboard")

page("app/datasets.html", "Kelola Dataset", """      <div class="page-header"><div><h1>Kelola Dataset</h1><p class="lead-sm" id="list-sub">Dataset dan status verifikasinya.</p></div>
        <a class="btn btn-primary" id="new-dataset" href="/app/dataset-form.html"><i class="bi bi-plus-lg me-1" aria-hidden="true"></i>Dataset Baru</a></div>
      <div class="card mb-3"><div class="card-body"><form id="filters" class="row g-2 align-items-end" role="search">
        <div class="col-md-6"><label class="form-label small" for="f-q">Cari judul / kata kunci</label><input type="search" class="form-control" id="f-q" name="q" maxlength="100" /></div>
        <div class="col-md-4"><label class="form-label small" for="f-status">Status</label><select class="form-select" id="f-status" name="status"></select></div>
      </form></div></div>
      <div class="card"><div class="table-responsive"><table class="table table-hover table-stack">
        <thead><tr><th>Dataset</th><th>Produsen</th><th>Status</th><th>Versi</th><th>Unduhan</th><th>Diperbarui</th></tr></thead>
        <tbody id="rows"></tbody></table></div><div id="empty"></div><div id="pager"></div></div>""", "datasets")

page("app/dataset-form.html", "Metadata Dataset", """      <nav aria-label="breadcrumb"><ol class="breadcrumb small"><li class="breadcrumb-item"><a href="/app/datasets.html">Kelola Dataset</a></li><li class="breadcrumb-item active" aria-current="page" id="crumb">Baru</li></ol></nav>
      <div class="page-header"><div><h1 id="form-title">Dataset Baru</h1><p class="lead-sm">Metadata mengikuti elemen umum katalog data (judul, deskripsi, topik, produsen, kata kunci, lisensi, cakupan waktu &amp; wilayah).</p></div></div>
      <form id="dataset-form" class="card" novalidate><div class="card-body"><div class="row g-3">
        <div class="col-12"><label class="form-label" for="title">Judul *</label><input class="form-control" id="title" name="title" required minlength="8" maxlength="200" /></div>
        <div class="col-12"><label class="form-label" for="description">Deskripsi *</label><textarea class="form-control" id="description" name="description" rows="4" required minlength="30" maxlength="3000"></textarea></div>
        <div class="col-md-6"><label class="form-label" for="topic_id">Topik *</label><select class="form-select" id="topic_id" name="topic_id" required></select></div>
        <div class="col-md-6" id="org-field"><label class="form-label" for="organization_id">Produsen data *</label><select class="form-select" id="organization_id" name="organization_id"></select></div>
        <div class="col-md-6"><label class="form-label" for="keywords">Kata kunci * <span class="text-muted small">(pisahkan dengan koma)</span></label><input class="form-control" id="keywords" name="keywords" maxlength="300" required /></div>
        <div class="col-md-6"><label class="form-label" for="license">Lisensi *</label><select class="form-select" id="license" name="license"></select></div>
        <div class="col-md-4"><label class="form-label" for="frequency">Frekuensi pembaruan *</label><select class="form-select" id="frequency" name="frequency"></select></div>
        <div class="col-md-4"><label class="form-label" for="temporal_start">Tahun awal *</label><input type="number" class="form-control" id="temporal_start" name="temporal_start" min="1900" max="2100" required /></div>
        <div class="col-md-4"><label class="form-label" for="temporal_end">Tahun akhir *</label><input type="number" class="form-control" id="temporal_end" name="temporal_end" min="1900" max="2100" required /></div>
        <div class="col-md-6"><label class="form-label" for="spatial_coverage">Cakupan wilayah *</label><input class="form-control" id="spatial_coverage" name="spatial_coverage" maxlength="150" required value="Kabupaten Contoh (fiktif)" /></div>
        <div class="col-md-6"><label class="form-label" for="unit">Satuan</label><input class="form-control" id="unit" name="unit" maxlength="100" placeholder="mis. jiwa, persen, ton" /></div>
        <div class="col-12"><label class="form-label" for="source">Sumber data *</label><input class="form-control" id="source" name="source" maxlength="200" required /></div>
        <div class="col-12"><label class="form-label" for="methodology">Metodologi / definisi operasional</label><textarea class="form-control" id="methodology" name="methodology" rows="3" maxlength="2000"></textarea></div>
      </div></div>
      <div class="card-footer bg-transparent d-flex justify-content-end gap-2"><a class="btn btn-light" href="/app/datasets.html" id="cancel">Batal</a><button type="submit" class="btn btn-primary" id="save">Simpan</button></div></form>""", "dataset-form")

ACTION_MODAL = """
    <div class="modal fade" id="action-modal" tabindex="-1" aria-labelledby="action-title" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="action-form" novalidate>
        <div class="modal-header"><h2 class="modal-title fs-5" id="action-title">Aksi</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button></div>
        <div class="modal-body" id="action-fields"></div>
        <div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button><button type="submit" class="btn btn-primary" id="action-submit">Kirim</button></div>
      </form></div>
    </div>"""
page("app/dataset.html", "Kelola Dataset", f"""      <nav aria-label="breadcrumb"><ol class="breadcrumb small"><li class="breadcrumb-item"><a href="/app/datasets.html">Kelola Dataset</a></li><li class="breadcrumb-item active" aria-current="page" id="crumb">Dataset</li></ol></nav>
      <div id="detail">{SPINNER}</div>""", "dataset-manage", ACTION_MODAL)

CRUD_MODAL = """
    <div class="modal fade" id="crud-modal" tabindex="-1" aria-labelledby="crud-title" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="crud-form" novalidate>
        <div class="modal-header"><h2 class="modal-title fs-5" id="crud-title">Data</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button></div>
        <div class="modal-body" id="crud-fields"></div>
        <div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button><button type="submit" class="btn btn-primary" id="crud-submit">Simpan</button></div>
      </form></div>
    </div>"""


def crud_page(file, title, lead, thead, add):
    page(f"app/{file}.html", title, f"""      <div class="page-header"><div><h1>{title}</h1><p class="lead-sm">{lead}</p></div>
        <button class="btn btn-primary" id="add"><i class="bi bi-plus-lg me-1" aria-hidden="true"></i>{add}</button></div>
      <div class="card"><div class="table-responsive"><table class="table table-hover table-stack">
        <thead><tr>{thead}<th class="text-end">Aksi</th></tr></thead><tbody id="rows"></tbody></table></div><div id="empty"></div></div>""", file, CRUD_MODAL)


crud_page("topics", "Topik", "Pengelompokan dataset menurut tema. Hanya administrator yang dapat mengubah.", "<th>Topik</th><th>Ikon</th><th>Dataset</th>", "Tambah Topik")
crud_page("organizations", "Produsen Data", "Organisasi perangkat daerah (fiktif) yang menghasilkan data.", "<th>Singkatan</th><th>Nama</th><th>Dataset</th><th>Akun</th>", "Tambah Produsen")
print("pages written")
