---
'@clerk/mosaic': minor
---

**Breaking:** Routed components keep their route in one default slot per page unless they have a `routingKey`. `UserProfile`, `OrganizationProfile`, `Profile` and `SignUp` take the new `routingKey` prop. A page with more than one routed component gives the others a `routingKey`; two components in the default slot, or two with the same key, log a warning. `path` is only read in path routing, where it is the pathname the component is mounted at, and a component in path routing without one logs a warning.

The default slot is `#/security` in hash routing, `?route=/security` in query routing (`routing.queryParam` renames `route`), and the pathname under `path` in path routing. A keyed component uses `#user=/security` or `?user=/security`. A component in virtual routing comes back from a redirect, such as OAuth or an email link, through the same hash slots. Mosaic's profile modals use the keys `modal.profile`, `modal.user-profile` and `modal.organization-profile`. `routing.modals` only puts those three in the URL; the create organization and invite members modals no longer go there. A route in the hash that Clerk's URL builders write, such as `#/continue?redirect_url=…`, opens the component in the default slot in every routing mode, if it has that page or step. One it doesn't have stays in the hash, since it may be your app's own route; a component in path routing takes any.

**Links from Clerk put their parameters in the query string in every routing mode**, as they already did in path routing. `/sign-up#/?redirect_url=/dashboard` becomes `/sign-up?redirect_url=/dashboard` when any routed component or `Waitlist` is on the page, with or without a `routingKey`. Your own hash params stay where they are. If your page uses a query parameter named `redirect_url`, `email_address`, `phone_number`, `username`, `first_name` or `last_name`, the value in the link replaces it, and these values can reach your server logs and analytics. `SignUp` redeems an invitation and fills in its fields from such a hash, and `Waitlist` fills in the email address from the links `clerk.buildWaitlistUrl()` builds.

| Before                                            | After                                                             |
| ------------------------------------------------- | ----------------------------------------------------------------- |
| `<MosaicProvider routing={{ keyPrefix }}>`        | removed; `routing={{ queryParam }}` names the default query param |
| `<UserProfile routing='query' path='/account' />` | `<UserProfile routing='query' routingKey='account' />`            |
| `<UserProfile />` and `<OrganizationProfile />`   | `<OrganizationProfile routingKey='organization' />`               |
| `?.user=security`, `#.user=security`              | `?route=/security`, `#/security`, or `?user=/security` with a key |
| `?.modal.user=security`                           | `?modal.user-profile=/security`                                   |
| `?l.user=security`, `?__clerk_link.user=security` | `#/security`, or `#user=/security` with a key                     |

URLs written in the old format, such as a bookmarked page or a redirect in flight during an upgrade, open the component on its first page.

Find usages with `git grep -nE "keyPrefix|__clerk_link|<(User|Organization)?Profile\b|<SignUp\b"`. Check every `path` prop on a component that isn't in path routing, and every page that renders two of these components.
