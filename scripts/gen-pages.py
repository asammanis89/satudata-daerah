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
    <script src="/theme-init.js"></script>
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


HERO_TITLE = "Data daerah yang sudah diperiksa walidata, tinggal unduh"
HERO_TEXT = "Cari dataset sektoral, lihat isinya dalam tabel dan grafik, lalu unduh sebagai CSV, Excel, atau JSON. Semua angka di portal ini sintetis."

page("index.html", "Beranda", f"""      <div class="container pb-4">
        <div class="row g-3 mb-3">
          <div class="col-lg-8"><section class="banner" aria-labelledby="home-title" data-editable-bg="banner">
            <div><span class="eyebrow"><i class="bi bi-geo-alt-fill me-1" aria-hidden="true"></i>Portal Data Terbuka · Kabupaten Contoh (fiktif)</span></div>
            <h1 id="home-title" data-editable="hero_title">Data daerah yang sudah diperiksa walidata, <span class="script">tinggal unduh</span></h1>
            <p data-editable="hero_text">{HERO_TEXT}</p>
            <div class="d-flex flex-wrap gap-2"><a class="btn btn-light" href="/katalog.html"><i class="bi bi-grid-3x3-gap-fill me-1" aria-hidden="true"></i>Jelajahi katalog</a><a class="btn btn-outline-light" href="#topik">Lihat topik</a></div>
          </section></div>
          <div class="col-lg-4"><div class="search-card">
            <h2><i class="bi bi-search me-2" aria-hidden="true"></i>Cari dataset</h2>
            <p class="small mb-0" style="color:#e0e9ff">Ketik judul, kata kunci, atau nama produsen data.</p>
            <form class="field" action="/katalog.html" role="search"><label class="visually-hidden" for="hero-q">Cari dataset</label><input id="hero-q" name="q" type="search" placeholder="mis. penduduk, sekolah, sampah" maxlength="100" /><button class="btn btn-primary" type="submit">Cari</button></form>
            <div class="small fw-semibold mb-2">Topik populer</div>
            <div class="chips" id="search-hints"></div>
            <div class="mt-auto pt-3 small" style="color:#e0e9ff"><i class="bi bi-shield-check me-1" aria-hidden="true"></i>Setiap dataset diperiksa walidata sebelum terbit.</div>
          </div></div>
        </div>
        <div class="row g-3 mb-4" id="home-stats" aria-label="Ringkasan katalog"></div>
        <div class="row g-3">
          <div class="col-lg-8">
            <div class="card mb-3"><div class="card-header d-flex justify-content-between align-items-center"><span><i class="bi bi-stars text-primary me-2" aria-hidden="true"></i>Baru terbit</span><a class="small" href="/katalog.html">Lihat semua</a></div>
              <div class="table-responsive"><table class="table table-hover table-stack"><thead><tr><th>Dataset</th><th>Produsen</th><th>Terbit</th></tr></thead><tbody id="home-recent"></tbody></table></div></div>
            <div class="card"><div class="card-header"><i class="bi bi-bar-chart-fill text-primary me-2" aria-hidden="true"></i>Paling banyak diunduh</div><div class="card-body">
              <div class="chart-box" style="height:240px"><canvas id="pop-chart" role="img" aria-label="Lima dataset dengan unduhan terbanyak"></canvas></div>
              <table class="visually-hidden" id="pop-table"></table></div></div>
          </div>
          <div class="col-lg-4 d-grid gap-3 align-content-start">
            <div class="side-card green"><h3><i class="bi bi-cloud-arrow-down-fill me-2" aria-hidden="true"></i>Unduh 3 format</h3><p>Setiap dataset tersedia sebagai CSV, Excel (XLSX), dan JSON, lengkap dengan metadata.</p><a class="btn btn-sm" href="/katalog.html">Mulai unduh</a></div>
            <div class="side-card pink"><h3><i class="bi bi-question-circle-fill me-2" aria-hidden="true"></i>Baru pertama kali?</h3><p>Pilih topik, buka dataset, lalu tekan tombol <b>Unduh</b>. File bisa langsung dibuka di Excel.</p><a class="btn btn-sm" href="/katalog.html">Lihat katalog</a></div>
            <div class="side-card dark"><h3><i class="bi bi-building-fill-gear me-2" aria-hidden="true"></i>Produsen data?</h3><p>Unggah file CSV atau Excel. Sistem memeriksa isinya, lalu walidata yang menerbitkan.</p><a class="btn btn-sm" href="/masuk.html">Masuk ruang kerja</a></div>
          </div>
        </div>
        <section class="mt-4" id="topik" aria-labelledby="topik-title">
          <div class="d-flex justify-content-between align-items-end mb-3"><h2 class="h4 mb-0" id="topik-title">Jelajahi menurut topik</h2><a href="/katalog.html">Semua dataset</a></div>
          <div class="row g-3" id="home-topics">{SPINNER}</div>
        </section>
      </div>""", "home")

page("katalog.html", "Katalog Data", f"""      <div class="container pb-4">
        <div class="page-header"><div><h1>Katalog Data</h1><p class="lead-sm" id="catalog-count">Dataset yang telah diverifikasi walidata.</p></div>
          <div class="d-flex align-items-center gap-2"><label class="small text-muted" for="f-sort">Urutkan</label>
          <select class="form-select form-select-sm w-auto" id="f-sort" name="sort" form="filters"><option value="newest">Terbaru</option><option value="popular">Terpopuler</option><option value="title">Judul A–Z</option></select></div></div>
        <div class="row g-4">
          <aside class="col-lg-3">
            <form id="filters" class="card filter-card" role="search"><div class="card-body">
              <div class="mb-3"><label class="form-label" for="f-q">Kata kunci</label><input type="search" class="form-control" id="f-q" name="q" maxlength="100" placeholder="Cari…" /></div>
              <div class="mb-3"><label class="form-label" for="f-topic">Topik</label><select class="form-select" id="f-topic" name="topic"></select></div>
              <div class="mb-3"><label class="form-label" for="f-org">Produsen data</label><select class="form-select" id="f-org" name="organization"></select></div>
              <button type="reset" class="btn btn-light w-100"><i class="bi bi-x-circle me-1" aria-hidden="true"></i>Hapus filter</button>
            </div></form>
          </aside>
          <div class="col-lg-9">
            <div class="small text-muted mb-2" id="result-range">Memuat…</div>
            <div class="row g-3" id="results">{SPINNER}</div><div id="pager" class="mt-3"></div>
          </div>
        </div>
      </div>""", "catalog")

page("data.html", "Dataset", f"""      <div class="container pb-4">
        <nav aria-label="breadcrumb"><ol class="breadcrumb small"><li class="breadcrumb-item"><a href="/katalog.html">Katalog</a></li><li class="breadcrumb-item active" aria-current="page" id="crumb">Dataset</li></ol></nav>
        <div id="dataset">{SPINNER}</div>
      </div>""", "dataset-public")

page("api.html", "API Data Terbuka", """      <div class="container pb-4" style="max-width: 1040px">
        <div class="doc-banner"><span class="topic-chip"><i class="bi bi-code-slash" aria-hidden="true"></i>Untuk pengembang</span><h1>API Data Terbuka</h1><p>REST, JSON, tanpa autentikasi, CORS terbuka untuk GET. Hanya dataset yang sudah terbit. Ini API demo portofolio: tanpa jaminan ketersediaan, datanya sintetis.</p></div>
        <div id="api-docs"></div>
      </div>""", "api-docs")

page("masuk.html", "Masuk", """      <div class="container py-4" style="max-width: 1040px"><div class="row g-4 align-items-start">
        <div class="col-lg-6">
          <span class="badge-soft">Ruang kerja</span>
          <h1 class="h2 mt-2 mb-1">Masuk ruang kerja data</h1>
          <p class="text-muted mb-4">Untuk produsen data, walidata, dan administrator. Portal dan API publik tidak memerlukan akun.</p>
          <div id="login-alert" class="alert d-none" role="alert"></div>
          <form id="login-form" class="card" novalidate><div class="card-body p-4">
            <div class="mb-3"><label for="email" class="form-label">Email</label><input type="email" class="form-control form-control-lg" id="email" name="email" autocomplete="username" required maxlength="150" /></div>
            <div class="mb-3"><label for="password" class="form-label">Kata sandi</label>
              <div class="input-group"><input type="password" class="form-control form-control-lg" id="password" name="password" autocomplete="current-password" required maxlength="200" />
              <button class="btn btn-outline-secondary" type="button" id="toggle-password" aria-label="Tampilkan kata sandi"><i class="bi bi-eye" aria-hidden="true"></i></button></div></div>
            <button type="submit" class="btn btn-primary btn-lg w-100" id="login-submit">Masuk</button>
          </div></form>
        </div>
        <div class="col-lg-6">
          <div class="d-flex justify-content-between align-items-baseline mb-2"><h2 class="h5 mb-0">Akun demo</h2><span class="small text-muted">kata sandi <code>Demo12345</code></span></div>
          <div class="d-grid gap-2">
            <button type="button" class="btn btn-light text-start demo-account p-3" data-email="produsen@satudata-demo.test"><span class="fw-semibold d-block">Produsen Data (Dinkes)</span><span class="small text-muted">produsen@satudata-demo.test — kelola &amp; unggah dataset kesehatan</span></button>
            <button type="button" class="btn btn-light text-start demo-account p-3" data-email="walidata@satudata-demo.test"><span class="fw-semibold d-block">Walidata</span><span class="small text-muted">walidata@satudata-demo.test — verifikasi &amp; terbitkan</span></button>
            <button type="button" class="btn btn-light text-start demo-account p-3" data-email="admin@satudata-demo.test"><span class="fw-semibold d-block">Administrator</span><span class="small text-muted">admin@satudata-demo.test — semua fitur, topik, produsen, akun, log</span></button>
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
page("app/site.html", "Tampilan Situs", f"""      <div class="page-header"><div><h1>Tampilan Situs</h1><p class="lead-sm">Ganti foto dan teks banner di beranda portal.</p></div>
        <div class="d-flex flex-wrap gap-2"><a class="btn btn-light" href="/"><i class="bi bi-eye me-1" aria-hidden="true"></i>Lihat hasil</a>
        <button type="button" class="btn btn-outline-danger" id="reset-site"><i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i>Kembalikan ke bawaan</button></div></div>
      <div class="alert alert-info small" role="note"><i class="bi bi-info-circle me-1" aria-hidden="true"></i>Perubahan di halaman ini hanya tersimpan di browser Anda. Pengunjung lain tetap melihat tampilan bawaan.</div>
      <div class="row g-3">
        <div class="col-lg-7"><div class="card h-100">
          <div class="card-header"><i class="bi bi-image text-primary me-2" aria-hidden="true"></i>Foto banner beranda</div>
          <div class="card-body">
            <img class="preview-img rounded-3 mb-3" id="banner-preview" src="/img/banner.webp" alt="Pratinjau foto banner beranda" width="800" height="350" />
            <div class="dropzone" id="banner-drop">
              <i class="bi bi-cloud-arrow-up-fill fs-2 text-primary d-block mb-1" aria-hidden="true"></i>
              <p class="mb-3">Seret foto ke sini, atau pilih dari perangkat Anda.</p>
              <div class="text-start mx-auto" style="max-width: 26rem">
                <label class="form-label fw-semibold" for="banner-file">Pilih foto banner</label>
                <input class="form-control" type="file" id="banner-file" name="banner" accept="image/jpeg,image/png,image/webp" aria-describedby="banner-file-help banner-file-error" />
                <div class="invalid-feedback" id="banner-file-error"></div>
                <div class="form-text" id="banner-file-help">JPG, PNG, atau WebP, maksimal 2 MB. Foto lebar (mis. 1600 × 700 piksel) paling pas.</div>
              </div>
            </div>
          </div>
        </div></div>
        <div class="col-lg-5"><form class="card h-100" id="text-form" novalidate>
          <div class="card-header"><i class="bi bi-fonts text-primary me-2" aria-hidden="true"></i>Teks banner</div>
          <div class="card-body">
            <div class="mb-3"><label class="form-label" for="hero_title">Judul</label><input class="form-control" id="hero_title" name="hero_title" placeholder="{HERO_TITLE}" aria-describedby="text-help" /></div>
            <div class="mb-3"><label class="form-label" for="hero_text">Keterangan</label><textarea class="form-control" id="hero_text" name="hero_text" rows="4" placeholder="{HERO_TEXT}" aria-describedby="text-help"></textarea></div>
            <div class="form-text" id="text-help">Biarkan kosong untuk memakai teks bawaan.</div>
          </div>
          <div class="card-footer bg-transparent text-end"><button type="submit" class="btn btn-primary" id="text-submit">Simpan teks</button></div>
        </form></div>
      </div>""", "site")
print("pages written")
