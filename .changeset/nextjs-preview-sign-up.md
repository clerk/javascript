---
'@clerk/mosaic': minor
'@clerk/nextjs': minor
'@clerk/react': minor
---

Export `SignUp` and its `SignUpProps` type from `@clerk/nextjs/preview` and `@clerk/react/preview`.

From `@clerk/nextjs/preview`, as with `<SignUp />` from `@clerk/nextjs`, it uses path routing on the route it renders on, so mount it on a catch-all route such as `app/sign-up/[[...sign-up]]/page.tsx`. Path routing supports the App Router without a `basePath`. The Pages Router and a `basePath` aren't supported yet.

```tsx
// app/sign-up/[[...sign-up]]/page.tsx
'use client';

import { SignUp, UIProvider } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <SignUp />
    </UIProvider>
  );
}
```

From `@clerk/react/preview`, it keeps the open screen in memory by default, so the URL does not change. Pass `routing='path'` and `path` to keep the open screen in the URL's pathname.

The preview has no `SignIn` yet, so keep the existing `<SignIn />`. When a new user picks a social provider on `<SignIn />` or Google One Tap and your instance still needs something from them, such as legal consent or a username, they're sent to the sign-up URL with that screen in its hash, such as `/sign-up#/continue`. With path routing this `SignUp` opens on that screen. With `@clerk/react/preview`'s default virtual routing it reads no screen from the hash yet, so they arrive on the start form instead. While the existing Clerk UI is loaded, a Protect challenge during sign-up shows in its modal.
