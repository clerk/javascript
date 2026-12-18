---
'@clerk/mosaic': minor
---

**Breaking:** Change how routed components share a page's URL.

- Only one routed component on a page can do without the new `routingKey` prop. Give one to every other, such as `<OrganizationProfile routingKey='organization' />`.
- `path` only applies to path routing, which now throws without one.
- `routing.keyPrefix` on `UIProvider` is removed. `routing.queryParam` names the query parameter that query routing uses, `route` by default.
- `routing.modals` only applies to the profile modals.

Links that Clerk builds to a step, such as `/sign-up#/continue?redirect_url=/dashboard`, now open it in every routing mode, and their parameters move to the query string.
