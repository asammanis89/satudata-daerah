# SatuData Daerah — API Documentation

## Public open-data API (`/api/v1`, no auth, CORS `*`, GET only)
| Endpoint | Parameters | Returns |
|---|---|---|
| `GET /v1/datasets` | `q`, `topic` (slug), `organization` (slug), `sort` = newest\|popular\|title, `page`, `per_page` ≤ 100 | `{data: [dataset…], meta}` — only published |
| `GET /v1/datasets/{slug}` | `view=1` increments view counter (portal only) | metadata, `columns[]` (`key`, `name`, `type`, `nulls`, `distinct`, `min`, `max`), `versions[]` |
| `GET /v1/datasets/{slug}/data` | `limit` ≤ 1000, `offset` | `{columns, data: [{key: value}], meta: {total, offset, limit}}` — typed values |
| `GET /v1/datasets/{slug}/download` | `format` = csv (default, UTF-8 BOM) \| json | file; increments download counter |
| `GET /v1/topics` · `/v1/organizations` | — | lists with published dataset counts |
| `GET /v1/stats` | — | totals (datasets, rows, downloads, producers, topics), recent, popular |

Errors: `{"message": "..."}` with 404 for an unknown or unpublished slug. Invalid query parameters fall back to their defaults.

```bash
curl "https://satudata-daerah-demo.space.fast/api/v1/datasets/angka-partisipasi-sekolah-menurut-jenjang/data?limit=2"
# {"columns":[{"key":"tahun","name":"Tahun","type":"year"},…],"data":[{"tahun":2020,"jenjang":"SD (7-12)","aps":99.5},…],"meta":{…}}
```

## Staff API (session cookie + `X-Requested-With: fetch` on writes)
| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/datasets?q&status&page` | A W P | producers: own organization |
| POST | `/datasets` | A P | metadata (see `datasetSchema`); producers' organization forced |
| GET | `/datasets/:id` | A W P (own) | + `completeness`, `versions[]` (columns, report), `events[]` |
| PUT | `/datasets/:id` | A P (own) | metadata update (logged with changed fields) |
| DELETE | `/datasets/:id` | A P (own) | only if never published (409 otherwise) |
| POST | `/datasets/:id/versions` | A P (own) | multipart `file` (CSV text), `source_format` csv\|xlsx, `original_name`; 422 + `report` on errors; 409 while under review |
| GET | `/datasets/:id/versions/:vid/rows?offset&limit` | A W P (own) | preview of any version |
| POST | `/datasets/:id/submit` | A P (own) | needs pending version and metadata ≥ 75 % |
| POST | `/datasets/:id/approve` | A W | `{note?}`; only when `diajukan` |
| POST | `/datasets/:id/revise` | A W | `{note}` ≥ 10 chars |
| GET/POST/PUT/DELETE | `/topics[/:id]`, `/organizations[/:id]` | read A W P, write A | delete in use → 409 |
| — | `/users`, `/activity-logs`, `/dashboard`, `/auth/*`, `/setup/*` | as in the other projects | producers need `organization_id` |
