---
'@clerk/mosaic': minor
---

Adds an `options` prop for setting card elevation.

`MosaicProvider` takes `options={{ elevation: 'flush' }}`. `OAuthConsent`, `CreateOrganization`, `OrganizationList`, `TaskChooseOrganization` and `TaskSetupMFA` take the same `options` prop, and their value wins over the provider's. A `flush` card has no shadow, no padding around its edges, and no dividers above its footer or branding, so it sits in your page's layout.

**Breaking:** A `Card.Root` inside a dialog is now always `overlay`, and ignores its `elevation` prop there.

| Before                                             | After                                   |
| -------------------------------------------------- | --------------------------------------- |
| `<Card.Root elevation='card' \| 'flush'>` in a dialog renders that elevation | renders `overlay` |

Find usages with `git grep -n "Card.Root elevation="`.
