---
'@clerk/astro': minor
---

Set `poppy: true` in `clerkMiddleware()` to serve `/.well-known/poppy.json` and `/.well-known/oauth-protected-resource` on demand in Astro SSR. Set `poppy.apis` to publish your MCP or OpenAPI endpoints in `poppy.json`. Prerendered pages are unchanged.
