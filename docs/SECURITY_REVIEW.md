# SatuData Daerah — Security Review

Self-review 2026-11-27. Shared baseline (sessions, PBKDF2, CSRF guard, parameterised SQL, escaping templates, CSP, demo-account
protection, generic errors, audit log) as in SIMPEG Lite. Specific to an open-data portal:

| Risk | Control | Evidence |
|---|---|---|
| Unpublished data leaking through the public API | every `/v1` query joins on `published_version_id`; data endpoints read only that version | API tests (drafts 404, old version served during review) |
| CORS exposing staff data | `/v1` reads no cookies and returns only public data; staff routes keep same-origin CORP and the CSRF guard | design + tests |
| Malicious or oversized uploads | ≤ 2 MB (header and body), binary content rejected (415), parsed as text only, never executed or served raw; limits on rows/columns/cell length | tests |
| Spreadsheet formula injection in downloads | values are stored typed; CSV export quotes fields; XLSX cells written as typed values by write-excel-file (no formulas) | review |
| Cross-organization tampering (IDOR) | producer scope checked on every dataset route; organization in request body ignored | tests |
| Self-approval | approve/revise limited to walidata/admin | tests |
| Stored XSS via metadata or cell text | all rendering through the escaping `html` template; CSP `script-src 'self'` | review |
| Resource exhaustion | rows chunked (≤ 200 per row), API `limit` ≤ 1000, catalogue `per_page` ≤ 100, uploads ≤ 5,000 rows | review |
| Personal data | aggregate synthetic statistics only; no individual-level datasets in the seed; UI warns against uploading personal data | seed review |

Accepted: public API has no rate limiting beyond Spacefast's edge protection; view/download counters can be inflated by repeated requests
(demo metric only); producers can edit metadata of a published dataset without re-review (changes are logged and visible in the event history).

`npm audit`: 0 vulnerabilities (2026-11-27).
