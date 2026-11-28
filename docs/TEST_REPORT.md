# SatuData Daerah — Test Report

Date: 2026-11-27 · Windows 10, Node 22.19, Python 3.12.6 · All results below come from runs in this session.

## Automated
| Check | Result |
|---|---|
| `npm run typecheck` | ✔ 0 errors |
| `npm test` (SQLite) | ✔ **44 / 44** — table processing 13, TS↔Python parity 3, API 14, auth 11, date normalisation 3 |
| Same suite on MariaDB 10.4.32 (`TEST_MYSQL_URL`) | ✔ **44 / 44** |
| `python -I -m unittest discover -s tools -v` | ✔ **9 / 9** |
| `npm run build` | ✔ worker 539.5 KiB; no inline scripts / `eval` (CSP-safe) |
| `npm audit` | ✔ 0 vulnerabilities |

### What the tests cover
- **Processing:** quotes/escaped quotes/CRLF/BOM/embedded newlines, `;` and tab detection, CSV round trip, plain/English/Indonesian numbers,
  calendar-valid dates in two formats, column keys, type inference + conversion + stats, blocking errors (duplicate/empty headers,
  ragged rows, no header, row limit), non-blocking warnings (duplicates, mixed types), locale heuristics (plain decimals kept,
  per-column fallback, dotted thousands next to integers), locale warning only on columns that used separators.
- **Parity:** every file in `samples/` gives identical errors, warnings, column types, stats and quality in TypeScript and Python.
- **Public API:** only published datasets listed/visible (drafts 404), search/topic filters, CORS header, typed rows with paging,
  CSV/JSON downloads counted, published version keeps serving during review, stats/topics/organizations.
- **Workflow:** draft → upload → preview → submit → approve (producer cannot approve) → visible in API; event history order;
  invalid upload 422 with report and nothing stored; binary file 415; revision with note; resubmit; re-upload replaces pending
  (old version kept as `rejected`, its chunks deleted, numbers not reused); upload blocked while under review (409).
- **Authorization:** cross-organization access 403, organization in body ignored for producers, walidata cannot create,
  producers cannot manage master data/users/audit log, admin-only accounts and log.
- **Master/users/dashboard:** topic/organization uniqueness and in-use protection, producer account requires organization,
  dashboard counts for walidata vs producer scope.

## Bugs found and fixed
| Found by | Issue | Fix |
|---|---|---|
| unit test | `1.250` in an Indonesian-notation table parsed as 1.25 | table-level notation hint |
| parity test | Python `round(92.5)` = 92 vs JS 93 | `js_round` (half-up) in Python |
| parity test | `1.350` next to `1200` read as 1.35 | dotted-thousands rule in both validators |
| API test | replaced pending version reused version number | keep row as `rejected`, delete its chunks |
| browser | years shown as "2.020" | no thousands formatting for `year` columns |
| browser | quick chart summed percentages by default | decimals default to average |
| browser | misleading "Indonesian notation converted" on integer columns | warn only when separators were used |

## Manual browser checks (local, narrow pane)
Home (stats, topics, recent, popular) · dataset page (preview, chart with avg, XLSX blob 3,377 bytes created) · catalogue filter by topic ·
producer: create dataset → drop an Indonesian-format CSV → report (4 rows, quality 96) → save v1 → submit ·
walidata: approve with note → dataset public with correct values · admin: drop a real XLSX generated in the browser (date cells) →
v2 pending while v1 stays published · walidata dashboard counts. No console errors.

## Live checks (https://satudata-daerah-demo.space.fast/)
Health · seed (12 datasets, 9 published) · catalogue total 9 with CORS `*` · typed rows (`aps: 99.5` from `99,5`) · CSV with BOM ·
draft hidden (404) · producer create + CSV upload (201, report) · invalid upload 422 · cross-organization 403 · submit → walidata approve ·
CSP header · runtime log without errors · demo reset afterwards.
One request during the check returned Spacefast `503 usage_unavailable` ("Workers allowance could not be checked"), a transient platform
response; the following requests succeeded.

## Not verified
Desktop-width screenshots (pane was narrow), screen reader, files near the 2 MB / 5,000-row limits on the live platform (covered by unit tests only).

## Redesign re-check (2026-11-27, "Statistical Bulletin")
`npm run typecheck` ✔ · `npm test` (SQLite) ✔ 44 / 44 · `npm run build` ✔ · anti-slop grep empty. MariaDB suite not re-run: the only
server change is one added column (`organization_acronym`) in the `/v1/stats` popular query.
Browser (local, 1280 px and 375 px): home, catalogue register, dataset page, workspace dashboard and dataset list render; no
horizontal scroll at 375 px. Found and fixed: `row g-5` gutters overflowed the container on narrow screens (12 px) → `g-4 gx-lg-5`.
Live v6: home headline, footer link "API data terbuka", catalogue (9 rows, Newsreader headings), `/api/health` ok.

## Redesign 2 + theme + motion + Tampilan Situs (2026-11-28)
`npm run typecheck` ✔ · `npm test` (SQLite) ✔ **56 / 56** (new: theme/count-up parsing 7, image sniffing/validation/text cleaning 5) ·
`npm run build` ✔ · `npm audit --omit=dev` ✔ 0 vulnerabilities. MariaDB suite not re-run (no server code changed in this round).
Browser (local, 1366 px and 375 px): light ↔ dark switch persists; headline/card/row/count-up motion completes to full opacity;
Tampilan Situs: PNG/JPEG/WebP made in the browser accepted and shown on the public page, SVG rejected with inline error + toast,
title saved and shown, reset clears it; no horizontal scroll at 375 px. Found and fixed: override text limit (160 → 240) shorter than a
default text; LaporWarga staff bar wrapped at 1366 px (menu now collapses below 1440 px); images dropped outside the dropzone opened in the tab.
Live v8 (https://satudata-daerah-demo.space.fast/): home, `/app/site`, `/theme-init.js` 200, `/api/health` ok. Console shows only the known
Spacefast analytics request blocked by our CSP and the expected 401 from `/auth/me` when signed out.
Not verified: screen reader, Safari/Firefox (View Transitions are Chromium-only and simply skipped elsewhere).
