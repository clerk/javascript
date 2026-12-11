---
'@clerk/nextjs': patch
---

Reduce server-side `auth()` overhead and skip redundant `@clerk/ui` script preloads when bundled UI is provided:

- Defer middleware-missing diagnostic file checks (`fs.existsSync`) in `auth()` so they only run when middleware headers are absent.
- Avoid encrypting `contentSecurityPolicy` middleware config into `x-clerk-request-data` and decrypt request data once per `getAuthDataFromRequest()` call.
- Default `prefetchUI` to `false` when `<ClerkProvider ui={...}>` is passed without a custom `CLERK_UI_URL` override.
