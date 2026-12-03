---
'@clerk/hono': minor
---

`clerkMiddleware()` now reads `CLERK_JWT_KEY`, `CLERK_DOMAIN`, `CLERK_PROXY_URL`, `CLERK_IS_SATELLITE`, `CLERK_SIGN_IN_URL`, `CLERK_TELEMETRY_DISABLED` and `CLERK_TELEMETRY_DEBUG` from the environment, including Cloudflare Workers bindings. Options passed to `clerkMiddleware()` still take precedence. Setting `CLERK_JWT_KEY` lets the middleware verify session tokens without fetching the JWKS.
