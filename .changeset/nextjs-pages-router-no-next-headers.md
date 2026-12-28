---
'@clerk/nextjs': patch
---

Pages Router apps no longer ship Next's server request code (`next/headers`: `cookies`, `headers`, draft mode) in the initial client JavaScript of every route when they render `ClerkProvider`.
