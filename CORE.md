# OneScan360 merchant core

`src/core/` is shared by every OneScan360 merchant repository. **Edit it only in the template**
(`~/Documents/onescan360-template`). Then sync it into each merchant repo and run that repo's tests.

Each merchant repo holds its own `merchants/<slug>/`, which is set as default in `package.json → onescan360.merchant`.
It also holds `merchants/demo-salon/`, a fictional fixture used by `tests/core.test.ts`. Never deploy demo-salon.

Sync (from a merchant repo root, on a branch):

```sh
rsync -a --delete ../onescan360-template/src/core/ src/core/
cp ../onescan360-template/tests/core.test.ts ../onescan360-template/tests/merchant-contract.test.ts tests/
cp ../onescan360-template/tests/helpers/handler.ts tests/helpers/
for f in vite.config.ts tailwind.config.js postcss.config.js scripts/select.mjs scripts/build-all.mjs; do cp ../onescan360-template/$f $f; done
npm run typecheck && npm test && npm run build
```

Record the template commit you synced from in `CORE-VERSION`.
