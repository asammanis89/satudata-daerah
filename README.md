# SatuData Daerah

**Portal data terbuka daerah** — dataset catalogue with DCAT-style metadata, CSV/Excel upload with automatic validation
and cleaning, a producer → walidata approval workflow, previews, quick charts, CSV/XLSX/JSON downloads and a public REST API.
Includes an offline **Python** validator that applies the same rules.

> ⚠️ **Independent portfolio demonstration.** Not affiliated with the Satu Data Indonesia portal or any institution, and not an
> official procedure. "Kabupaten Contoh", its agencies and every number are **synthetic**.

| | |
|---|---|
| Status | DEPLOYED (verified 2026-11-27, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)) |
| Live demo | https://satudata-daerah-demo.space.fast/ — public API: `/api/v1/datasets` |
| Stack | TypeScript · Hono · zod · Vite · Bootstrap 5.3 · Chart.js · read-excel-file / write-excel-file · Python 3 (tools) |
| Runtime | Spacefast Functions (worker) + static CDN; Node 22 locally |
| Database | Space DB via D1 API (MySQL); SQLite locally; tested on SQLite and MariaDB |
| Tests | 44 Vitest (SQLite and MariaDB) + 9 Python unittest + TS↔Python parity ([docs/TEST_REPORT.md](docs/TEST_REPORT.md)) |

## Features
- **Public portal:** search, filter by topic/producer, sort, paginate; dataset page with metadata, column structure, paged preview,
  quick chart builder (group by + sum/avg/count, bar/line), downloads (CSV, Excel, JSON), version history, API snippet
- **Open data API** `/api/v1` (read-only, JSON, CORS `*`): datasets, metadata, typed rows with paging, downloads, topics, producers, stats
- **Data processing** (`src/shared/table.ts`): RFC 4180 CSV parser with `, ; tab` detection, BOM/CRLF handling, null tokens,
  type inference (integer, decimal, year, date, month, text), Indonesian number notation (`1.234,5`), date normalisation,
  limits, duplicate/ragged/empty detection, quality score — run in the browser for instant preview and again on the server
- **Excel upload:** first sheet read in the browser (dates preserved) and converted to CSV; the server re-validates
- **Workflow:** draft → diajukan → terbit, or revisi with a note; published datasets keep serving the last approved version while
  an update is reviewed; version numbers never reused; metadata completeness check before submission
- **Roles:** produsen data (own organization only), walidata (verify/publish), admin (everything incl. topics, producers, accounts, audit log)
- **Python tool** `tools/datacheck.py`: same validation offline, JSON report, writes a cleaned CSV

## Demo accounts
Password for all: `Demo12345` — `produsen@satudata-demo.test` (Dinkes), `produsen2@satudata-demo.test` (Disdik),
`walidata@satudata-demo.test`, `admin@satudata-demo.test`. Sample upload files are in [`samples/`](samples).

## Run locally
```bash
npm install
npm run dev     # API http://127.0.0.1:8789 (SQLite, seeded) + web http://localhost:5175
python -I tools/datacheck.py samples/posyandu-format-indonesia.csv --clean bersih.csv
```

## Quality gates
```bash
npm run typecheck && npm test && npm run build && npm audit
python -I -m unittest discover -s tools -v
TEST_MYSQL_URL=mysql://user:pass@127.0.0.1:3307/satudata_test npm test
```

## Documentation
[Product spec](docs/PRODUCT_SPEC.md) · [Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE_DESIGN.md) ·
[API](docs/API_DOCUMENTATION.md) · [Design system](docs/DESIGN_SYSTEM.md) · [User guide (ID)](docs/USER_GUIDE.md) ·
[Test report](docs/TEST_REPORT.md) · [Security review](docs/SECURITY_REVIEW.md) · [Deployment](docs/DEPLOYMENT.md) ·
[Attributions](OPEN_SOURCE_ATTRIBUTIONS.md)

## License
No license chosen yet — the author should add a `LICENSE` file before publishing the repository.
