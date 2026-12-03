---
'@clerk/hono': minor
---

`clerkMiddleware()` now reads these environment variables from `process.env` or from Cloudflare Workers bindings:

- `CLERK_JWT_KEY`
- `CLERK_DOMAIN`
- `CLERK_PROXY_URL`
- `CLERK_IS_SATELLITE`
- `CLERK_SIGN_IN_URL`
- `CLERK_TELEMETRY_DISABLED`
- `CLERK_TELEMETRY_DEBUG`

An option passed to `clerkMiddleware()` overrides the matching variable. With `CLERK_JWT_KEY` set, the middleware verifies session tokens without fetching the JWKS when the key type matches the token's algorithm.
