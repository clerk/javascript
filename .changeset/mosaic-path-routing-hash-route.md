---
'@clerk/mosaic': patch
---

A component in path routing now opens on a route given in the URL hash, as Clerk's URL builders and the existing components write it: `/sign-up#/continue?redirect_url=/dashboard` becomes `/sign-up/continue?redirect_url=/dashboard`. The hash's params move into the query string and win over a param of the same name. A hash that does not start with `/` is left alone.
