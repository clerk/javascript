---
'@clerk/backend': patch
---

Fixes `authenticateRequest()` forwarding the incoming request's `User-Agent` header when verifying machine tokens (such as opaque `oat_` OAuth access tokens) instead of using the SDK's configured `userAgent`.

Includes the HTTP status code in `unexpected-error-<status>` auth reasons and preserves Backend API error messages for non-401/404 machine token verification failures.
