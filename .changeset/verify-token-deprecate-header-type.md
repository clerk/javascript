---
'@clerk/backend': patch
---

Deprecate the `headerType` option of `verifyToken()`. `verifyToken()` only verifies session tokens and JWT template tokens, which always have the `JWT` header type, so the option can only make verification fail. To verify OAuth access tokens, use `authenticateRequest(request, { acceptsToken: 'oauth_token', audience })`. Editors now also show the docs and deprecations of every `verifyToken()` option, which the published types used to drop.
