---
'@clerk/tanstack-react-start': minor
---

Use `clerkMiddleware({ poppy: true })` to serve `/.well-known/poppy.json` and `/.well-known/oauth-protected-resource` without adding routes. Set `poppy: { apis: [...] }` to list your MCP or OpenAPI endpoints in `poppy.json`.
