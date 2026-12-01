---
'@clerk/mosaic': minor
---

Adds links that open a Mosaic component on a given page, in every routing mode.

A link is a query param named after the component's base: `?l.user=security` opens the `UserProfile` at `/user` on its security page, and `?l.modal.user=account` opens the profile modal. `routing={{ keyPrefix: { link: 'back' } }}` on `MosaicProvider` changes the `l` prefix, and links named `__clerk_link.user` are read as well. The param is removed as the page loads, and the component opens on that page when it appears, even if it mounts later. The link is dropped if the pathname changes first.

Redirect flows in `UserProfile` (connecting an OAuth or enterprise account, and verifying an email address through an identity provider) return to the page and modal they started from, through such a link in `virtual` mode and through the component's own URL in the other modes. The `__clerk_mosaic_modal` query param is no longer written or read. `MosaicProvider` now reads the URL for links and modals inside its own Suspense boundaries, so it no longer makes the app under it need one, under Next.js Cache Components included.
