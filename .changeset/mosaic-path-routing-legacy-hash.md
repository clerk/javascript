---
'@clerk/mosaic': patch
---

`UserProfile`, `OrganizationProfile` and `Profile` now open the page named in a hash that starts with `#/`, the form Clerk's URL builders and redirects use, as the components in `@clerk/ui` do. The component shows that page on its first render, or right after hydration on a server-rendered page. The parameters after it then move into the query string and replace the ones of the same name there, every value of a repeated key is kept, and the hash is removed, all in one history entry.

- With `routing='path'`, `/user#/security?x=1` becomes `/user/security?x=1`.
- With `routing='hash'`, `/user#/security?x=1` becomes `/user?x=1#.user=security`.
- With `routing='query'`, `/user#/security?x=1` becomes `/user?x=1&.user=security`, and with the default `routing='virtual'` it becomes `/user?x=1`.

In every mode the component reads the hash only on a page under its `path`, so pass the page's pathname as `path` when the component is mounted somewhere else.

Other hashes, such as `#section` or `#.user=security`, are left alone. So is a `#/` hash on a page that is under no component's `path`, such as the route of a host app that routes in the hash, and a modal is never opened by one.

A component opened by a link in the query string, such as `?l.user=security`, now shows the linked page the same way. It used to show its own first page until the link had been read.
