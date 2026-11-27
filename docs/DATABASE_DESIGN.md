# SatuData Daerah — Database Design

Source: `src/server/db/migrations.ts` (4 migrations, MySQL or SQLite DDL).

```mermaid
erDiagram
  topics ||--o{ datasets : ""
  organizations ||--o{ datasets : "producer"
  organizations ||--o{ users : "produsen accounts"
  datasets ||--o{ dataset_versions : ""
  dataset_versions ||--o{ dataset_chunks : "rows (JSON)"
  datasets ||--o{ dataset_events : "process history"
  datasets |o--|| dataset_versions : "published_version_id"
  users |o--o{ dataset_versions : "created_by / reviewed_by"
  users ||--o{ sessions : ""
```

| Table | Notes |
|---|---|
| `topics` | `slug`, `name` UNIQUE, Bootstrap icon name |
| `organizations` | `slug`, `name`, `acronym` UNIQUE |
| `users` | `role` ∈ admin/walidata/produsen, `organization_id` (required for produsen) |
| `datasets` | metadata (title, description, topic, organization, keywords, license, frequency, temporal start/end, spatial coverage, unit, source, methodology), `status`, `review_note`, `published_version_id` (no FK constraint to avoid a cycle; maintained by the approve transaction), counters |
| `dataset_versions` | `version_no` UNIQUE per dataset, source filename/format, row/column counts, `columns_json` (key, type, nulls, distinct, min, max), `report_json` (errors, warnings, stats), `quality`, `status`, reviewer |
| `dataset_chunks` | PK (`version_id`, `chunk_no`), `rows_json` LONGTEXT (≤ 200 typed rows) |
| `dataset_events` | created / metadata_updated / uploaded / submitted / approved / revision_requested + note |
| `sessions`, `rate_limits`, `activity_logs` | as in the other projects |

Indexes: `datasets(published_version_id, published_at)` for the public catalogue, `status`, `topic_id`, `organization_id`;
`dataset_events(dataset_id, created_at)`.

## Seed (`src/server/db/seed.ts`)
8 topics, 6 fictional agencies of "Kabupaten Contoh", 8 accounts, 12 datasets generated as CSV text and pushed through
`analyzeTable` + `storeVersion` (the real pipeline): 9 published (one with an update under review), 1 submitted, 1 in revision, 1 draft.
One dataset is generated with Indonesian decimal notation on purpose.
