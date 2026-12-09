---
'@clerk/mosaic': minor
'@clerk/nextjs': minor
'@clerk/react': minor
---

Export the user and organization profile panels from `@clerk/nextjs/preview` and `@clerk/react/preview`, so you can mount a whole profile page, such as the user's security settings or the organization's members, on any page without the full profile. Each panel reads the user or active organization from Clerk. The user panels render nothing when nobody is signed in, the organization panels render nothing when no organization is active, and the API keys panels also render nothing when API keys are off for the instance.

- User profile: `UserProfileProfilePanel`, `UserProfileSecurityPanel`, `UserProfileAPIKeysPanel`
- Organization profile: `OrganizationProfileGeneralPanel`, `OrganizationProfileMembersPanel`, `OrganizationProfileSecurityPanel`, `OrganizationProfileAPIKeysPanel`

Each panel's props type is exported with it, for example `UserProfileSecurityPanelProps`. `UserProfileProfilePanel`, `UserProfileSecurityPanel` and `OrganizationProfileGeneralPanel` take the sections to show as `children`, in the order you list them. The members, organization security and API keys panels take an optional `fallback` to show while Clerk loads, and the API keys panels also take `perPage` and `showDescription`.

```tsx
import {
  UserProfilePasskeysSection,
  UserProfilePasswordSection,
  UserProfileSecurityPanel,
} from '@clerk/nextjs/preview';

<UserProfileSecurityPanel>
  <UserProfilePasswordSection />
  <UserProfilePasskeysSection />
</UserProfileSecurityPanel>;
```
