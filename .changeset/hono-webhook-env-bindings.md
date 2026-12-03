---
'@clerk/hono': patch
---

`verifyWebhook()` now reads `CLERK_WEBHOOK_SIGNING_SECRET` from the Hono context's environment, so it finds the secret in Cloudflare Workers bindings without passing `signingSecret`.
