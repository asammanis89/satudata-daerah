# SatuData Daerah — Product Specification

> Independent portfolio demonstration inspired by regional data-governance practice. Not the Satu Data Indonesia portal and
> not an official procedure. Synthetic data only.

## Problem
Regional agencies publish statistics as scattered spreadsheets with inconsistent formats (comma vs dot decimals, merged headers,
empty rows), little metadata and no review. Citizens and analysts cannot find, trust or reuse them programmatically.

## Users
| Role | Needs |
|---|---|
| Public user / developer | Find datasets, understand them (metadata, columns), preview, chart, download, call an API |
| Produsen data (agency operator) | Describe datasets, upload new data versions quickly, see validation problems before submitting |
| Walidata (data steward) | Review metadata completeness and data quality, publish or return with notes |
| Administrator | Manage topics, producers, accounts, audit log |

## Workflow
```mermaid
stateDiagram-v2
  [*] --> draft: create metadata (produsen/admin)
  draft --> draft: upload version (validated)
  draft --> diajukan: submit (needs pending version + metadata ≥ 75 %)
  diajukan --> terbit: approve (walidata/admin) → version published
  diajukan --> revisi: request revision with note
  revisi --> diajukan: fix metadata / upload new version, submit
  terbit --> diajukan: upload update + submit (old version stays public)
```

## Acceptance criteria (selection)
- **Upload:** CSV ≤ 2 MB / 5,000 rows / 40 columns; blocking errors (empty/duplicate headers, ragged rows, too long cells, limits)
  return 422 with a report and store nothing; warnings (empty cells, duplicates, mixed types, locale conversion) do not block.
- **Cleaning:** `1.234,5` → 1234.5 when the table uses comma decimals; `1.350` next to `1200` → 1350; `31/12/2024` → `2024-12-31`;
  `-`, `NA`, `null`, empty → null; whitespace trimmed; fully empty rows dropped.
- **Excel:** first sheet; date cells become ISO dates; then the same CSV pipeline.
- **Isolation:** producers see and edit only their organization's datasets; the organization in the request body is ignored for them.
- **Publication:** approve marks the pending version `published`, older published version `superseded`; public API serves only published data.
- **Re-upload:** a new upload replaces a pending one (marked "Diganti unggahan baru", data removed); version numbers are never reused.
- **Deletion:** only datasets never published can be deleted.
- **API:** read-only, CORS `*`, typed JSON rows, CSV with BOM for Excel compatibility, download counter.

## Non-functional
Same security baseline as SIMPEG Lite/LaporWarga; responsive; accessible charts (hidden data tables); browser validation mirrors
the server; Python tool mirrors both (parity test).

## Out of scope
Authenticated/private datasets, API keys and quotas, harvesting from other portals, geospatial formats, automatic metadata translation.
