---
'@clerk/mosaic': minor
---

**Breaking:** The root `@clerk/mosaic` entry no longer exports the feature components or `MosaicProvider`. Import them from `@clerk/nextjs/preview` instead, where `MosaicProvider` is now called `UIProvider`. The root entry keeps `PortalProvider`, and the per-component `@clerk/mosaic/components/*` and `@clerk/mosaic/primitives/*` entries are unchanged.

| Before                                               | After                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------- |
| `import { UserButton } from '@clerk/mosaic'`         | `import { UserButton } from '@clerk/nextjs/preview'`          |
| `import { MosaicProvider } from '@clerk/mosaic'`     | `import { UIProvider } from '@clerk/nextjs/preview'`          |
| `import type { MosaicProfile } from '@clerk/mosaic'` | `import type { ProfileOptions } from '@clerk/nextjs/preview'` |

The same applies to `OAuthConsent`, `OrganizationProfile`, `OrganizationSwitcher`, `Profile`, `Switcher`, `UserAvatar`, `UserProfile`, their props types, and the `RouterAdapter`, `RoutingOptions`, `RoutingMode` and `ModalRoutingMode` types.

Import the stylesheet from `@clerk/nextjs/preview/styles.css` instead of `@clerk/mosaic/styles.css` when using these components.

Find usages with `git grep -n "from '@clerk/mosaic'"`.
