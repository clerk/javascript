---
'@clerk/nuxt': minor
---

Set `clerk.poppy: true` in `nuxt.config.ts` to serve `/.well-known/poppy.json` and `/.well-known/oauth-protected-resource`. Set `clerk.poppy` to an object with an `apis` list to publish your MCP or OpenAPI endpoints in `poppy.json`.
