---
'@clerk/nextjs': patch
---

Stop bundling `next/headers` into the initial client JavaScript of Pages Router apps. The App Router `ClerkProvider` now loads its cache-invalidation server action in a separate chunk, which it starts fetching when it mounts, so Pages Router apps no longer ship Next's server request code (`cookies`, `headers`, draft mode) on every route.
