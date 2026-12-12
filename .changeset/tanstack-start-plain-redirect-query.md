---
'@clerk/tanstack-react-start': patch
---

Fix query parameters in Clerk redirects being JSON-quoted by TanStack Router. A redirect to `/dashboard?tab=1` previously arrived as `?tab=%221%22`; it now arrives as `?tab=1`. Clerk redirects are parsed by your router's `parseSearch` the same way as a URL loaded in the address bar, so routes with `validateSearch` receive the same values on a Clerk redirect as on a full page load (for example the number `1` rather than the string `"1"`). Custom-scheme redirects allowed by `allowedRedirectProtocols` now open through Clerk instead of being routed inside the app.
