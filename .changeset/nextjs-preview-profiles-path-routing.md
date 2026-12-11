---
'@clerk/nextjs': minor
---

`Profile`, `UserProfile` and `OrganizationProfile` from `@clerk/nextjs/preview` now use path routing on the route they render on, the same as `<UserProfile />` and `<OrganizationProfile />` from `@clerk/nextjs`. Each page of the profile goes in the URL, so mount them on a catch-all route such as `app/user-profile/[[...user-profile]]/page.tsx`. `path` defaults to the route the profile renders on. As with `@clerk/nextjs`, `routing='hash'` keeps the page in the URL's hash instead and needs no catch-all route. The `ProfileProps`, `UserProfileProps` and `OrganizationProfileProps` types they take are exported too.

```tsx
// app/user-profile/[[...user-profile]]/page.tsx
'use client';

import { UIProvider, UserProfile } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <UserProfile />
    </UIProvider>
  );
}
```
