---
'@clerk/react': patch
---

Fix `clerk.navigate()` from `useClerk()` so it returns a promise you can await until the navigation finishes. Before, it returned `undefined` as soon as the navigation started.
