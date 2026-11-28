# Browser audit replay

These are manual CUA journey protocols, not a Playwright E2E test suite. Run them through the supported browser automation surface. The existing `npm test` suite uses mocks and is recorded separately. Evidence and outcomes live in `.userflow/runs/20261123T051245Z-7602ae9`.

This bounded audit covers the 31 previously discussed goals, not every parameter/permission permutation. Eight goals passed their bounded browser checks, two failed, four were partially exercised and seventeen were not exercised. Do not label this an exhaustive uf-run release certification. A fresh context and disposable emulator accounts are needed for continuation.
