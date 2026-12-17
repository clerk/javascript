---
'@clerk/astro': patch
'@clerk/express': patch
'@clerk/nuxt': patch
---

Pass the options from `clerkMiddleware()` to the Backend API client it uses to authenticate requests. This fixes users being unexpectedly signed out when `secretKey` is passed to `clerkMiddleware()` instead of being set as an environment variable.
