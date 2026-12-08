---
'@clerk/astro': patch
---

Reduce the per-request overhead of `clerkMiddleware()`. Each internal configuration lookup now reads only the environment variable it needs instead of every Clerk variable.
