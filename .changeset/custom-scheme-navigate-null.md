---
'@clerk/shared': patch
'@clerk/clerk-js': patch
---

Fix custom-scheme deep links (such as `myapp://callback?redirect=null`) losing the first occurrence of `null` when Clerk passes them to a custom `routerPush` or `routerReplace`. The router now receives the full URL unchanged.
