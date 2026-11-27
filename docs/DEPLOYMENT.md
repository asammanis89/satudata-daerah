# SatuData Daerah — Deployment (Spacefast)

> **DEPLOYED and verified 2026-11-27** — https://satudata-daerah-demo.space.fast/ (Space `satudata-daerah-demo`, team `ardha-team`,
> public, `noindex`). Public API: https://satudata-daerah-demo.space.fast/api/v1/datasets

Procedure (same as the other projects):
```bash
cd projects/03-satudata-daerah
npm ci && npm run typecheck && npm test && npm run build
npx spacefast publish ./dist --prebuilt --team ardha-team --slug satudata-daerah-demo --name "SatuData Daerah (Demo Portofolio)" --access public --noindex
node -e "process.stdout.write(require('crypto').randomBytes(24).toString('hex'))" > .setup-token   # git-ignored
npx spacefast env set SETUP_TOKEN --secret --value-from-stdin --space satudata-daerah-demo < .setup-token
npx spacefast env set DEMO_MODE true --space satudata-daerah-demo
npx spacefast env set DB_DIALECT mysql --space satudata-daerah-demo
curl -X POST https://satudata-daerah-demo.space.fast/api/setup/seed -H "Authorization: Bearer $(cat .setup-token)" -H "X-Requested-With: fetch"
```

## Verification (2026-11-27)
See `TEST_REPORT.md` → "Live checks": seed (8 topics, 6 producers, 12 datasets, 9 published), catalogue + CORS, typed rows, CSV download,
draft hidden, producer create/upload/invalid upload/submit, cross-organization 403, walidata approve, CSP header, runtime log clean,
demo data reset afterwards. One transient Spacefast `503 usage_unavailable` was observed and not reproducible.
