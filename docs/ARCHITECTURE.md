# SatuData Daerah — Architecture

Same platform shape as the other projects (static Vite pages + one Hono worker on Spacefast Functions + Space DB through the
D1-style `Db` interface). This document covers what is specific to the data portal.

## Data processing pipeline
```mermaid
flowchart LR
  F[CSV or XLSX file] -->|XLSX: read-excel-file, first sheet, dates → ISO| C[CSV text]
  F -->|CSV| C
  C --> B[Browser: parseCsv + analyzeTable → instant report & preview]
  C -->|multipart upload| S[Worker: parseCsv + analyzeTable again]
  S -->|errors| R[422 + report, nothing stored]
  S -->|ok| V[dataset_versions row + JSON chunks of 200 rows]
  P[Python tools/datacheck.py] -. same rules, offline .- B
```
- One module, `src/shared/table.ts`, is imported by the browser and the worker. The server never trusts the browser's result.
- Rows are stored as JSON arrays in chunks of 200 (`dataset_chunks`); reading `offset/limit` touches only the needed chunks.
  A 5,000-row upload is 25 chunk rows inserted in a single statement (3 parameters each, under the broker's 256-parameter limit).
- Cell values are typed at upload time (numbers, ISO dates), so the API returns typed JSON and charts need no parsing.

## Number-notation heuristic
1. If any cell in the table uses a comma decimal (`12,5`, `1.234,5`), try Indonesian notation first for every column.
2. Otherwise, a column where dotted values are all 3-digit groups (`1.350`) and another value is a plain number ≥ 1000 is read as thousands.
3. Otherwise plain notation (`1234.5`, `1,234.5`) first. A column is numeric only if **every** non-null value parses; else text
   (with a "mixed types" warning when ≥ 80 % parsed).

## Workflow implementation
- `datasets.status`: draft / diajukan / revisi / terbit; `datasets.published_version_id` decides public visibility.
- `dataset_versions.status`: pending / published / superseded / rejected.
- Approve = one `batch()` transaction: supersede old published, publish pending, update dataset, write event.
- `dataset_events` is the human-readable process history shown to staff; `activity_logs` is the security audit trail.

## Public API
`src/server/routes/public.ts`, mounted at `/api/v1`, sets `Access-Control-Allow-Origin: *` and `Cross-Origin-Resource-Policy: cross-origin`.
No cookies are read, so CORS cannot leak staff data. The portal pages use the same API as third parties.

## Python tool
`tools/datacheck.py` (standard library only) re-implements the rules for data stewards working offline. `tests/parity.test.ts`
runs it on every file in `samples/` and requires identical errors, warnings, column types, stats and quality score.
The parity test found two real discrepancies during development (banker's rounding vs `Math.round`, dotted thousands) — both fixed.

## Role matrix
| Capability | admin | walidata | produsen | public |
|---|:-:|:-:|:-:|:-:|
| Catalogue, API, downloads | ✔ | ✔ | ✔ | ✔ |
| Create / edit metadata, upload, submit | ✔ (any org) | ✖ | own org | ✖ |
| Approve / request revision | ✔ | ✔ | ✖ | ✖ |
| Delete never-published dataset | ✔ | ✖ | own org | ✖ |
| Topics / producers write | ✔ | read | read | ✖ |
| Accounts, audit log, demo reset | ✔ | ✖ | ✖ | ✖ |
