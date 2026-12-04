---
'@clerk/backend': patch
---

Return a descriptive `token-invalid` error from `verifyToken()` when given an OAuth 2.0 JWT access token (`typ` of `'at+jwt'` or `'application/at+jwt'`), directing callers to `authenticateRequest(request, { acceptsToken: 'oauth_token', audience })` instead of reporting `'Invalid session token category.'`.
