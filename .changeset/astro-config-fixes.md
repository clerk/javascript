---
'@clerk/astro': patch
---

Fix several configuration options that were ignored or misread.

- Passing `telemetry: false` to the `clerk()` integration now disables telemetry in the browser.
- `PUBLIC_CLERK_IS_SATELLITE=false` is no longer treated as a satellite application in the browser.
- `CLERK_JWT_KEY` is now used by `clerkMiddleware()` for networkless session token verification. If your environment already sets `CLERK_JWT_KEY`, make sure it matches your instance's current JWKS public key, because a stale value now fails session verification.
- `<Show>` now honors `treatPendingAsSignedOut` on server-rendered pages.
- On the Cloudflare adapter with Astro 5, variables missing from the runtime environment now fall back to build-time values.
