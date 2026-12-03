---
'@clerk/mosaic': patch
---

Stop installing `@wallet-standard/core` and its dependencies alongside `@clerk/mosaic`. The wallet discovery code the Web3 wallets section uses now ships inside the package and still loads only when that section renders.
