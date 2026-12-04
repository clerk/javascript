---
'@clerk/mosaic': patch
---

`UserProfile`, `OrganizationProfile` and `Profile` with `routing='path'` or `routing='hash'` now open the page named in a hash that starts with `#/`, the form Clerk's URL builders and redirects use, as the components in `@clerk/ui` do. The URL is replaced, and the component renders once it has changed. In path routing the page moves into the pathname, so `/user#/security?x=1` becomes `/user/security?x=1`. In hash routing it moves into the component's own hash parameter, so `/app#/security?x=1` becomes `/app?x=1#.user=security`. Either way, the parameters after the page move into the query string and replace any of the same name there. Other hashes, such as `#section` or `#.user=security`, are left alone.
