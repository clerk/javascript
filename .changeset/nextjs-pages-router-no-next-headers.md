---
'@clerk/nextjs': patch
---

Stop bundling `next/headers` into Pages Router client JavaScript. The App Router `ClerkProvider` now loads its cache-invalidation server action on demand, so Pages Router apps no longer ship Next's server request code (`cookies`, `headers`, draft mode) on every route.
