---
'@clerk/mosaic': minor
'@clerk/nextjs': minor
---

Export the user and organization profile sections from `@clerk/nextjs/preview`, so you can mount a single section, such as passkeys or the organization's danger zone, on any page without the full profile. Each section reads the user or active organization from Clerk, takes an optional `fallback` to show while Clerk loads, and renders nothing when its feature is unavailable.

- User profile: `UserProfileActiveDevicesSection`, `UserProfileConnectedAccountsSection`, `UserProfileDangerSection`, `UserProfileEmailSection`, `UserProfileEnterpriseAccountsSection`, `UserProfileMFASection`, `UserProfilePasskeysSection`, `UserProfilePasswordSection`, `UserProfilePhoneSection`, `UserProfileProfileSection`, `UserProfileWeb3WalletsSection`
- Organization profile: `OrganizationProfileDangerSection`, `OrganizationProfileProfileSection`

Each section's props type is exported with it, for example `UserProfilePasskeysSectionProps`. `UserProfileConnectedAccountsSection` takes `additionalOAuthScopes`, and `OrganizationProfileDangerSection` takes `afterLeaveOrganizationUrl`, matching the same props on `<UserProfile />` and `<OrganizationProfile />`.

```tsx
import { OrganizationProfileDangerSection, UserProfilePasskeysSection } from '@clerk/nextjs/preview';

<UserProfilePasskeysSection />
<OrganizationProfileDangerSection afterLeaveOrganizationUrl='/organizations' />
```
