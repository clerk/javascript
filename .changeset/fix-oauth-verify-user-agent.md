---
'@clerk/backend': patch
---

Fix `authenticateRequest()` sending the incoming request's `User-Agent` to the Clerk Backend API when it verifies OAuth access tokens, M2M tokens, and API keys. Some clients, such as Python's `urllib`, were blocked with a 403 and their valid tokens were rejected with `unexpected-error`. Verification now sends the SDK's own `User-Agent`, the same as `clerkClient`.

When verification fails with an unexpected Backend API error, the auth message now includes the API's error message.
