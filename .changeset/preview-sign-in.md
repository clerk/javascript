---
'@clerk/mosaic': minor
'@clerk/nextjs': minor
'@clerk/react': minor
---

Export `SignIn` and its `SignInProps` type from `@clerk/nextjs/preview` and `@clerk/react/preview`.

It signs users in with an email address or username and then a password, an email code or an SMS code, or with a social connection. It also covers a forgotten password, second factors, the check for a new device, and session tasks.

From `@clerk/nextjs/preview`, it uses path routing under the `path` you pass, so it needs a catch-all route there. Render it from that route's `layout.tsx`, with a `page.tsx` that renders nothing. Path routing supports the App Router without a `basePath`.

```tsx
// app/sign-in/layout.tsx
'use client';

import { SignIn, UIProvider } from '@clerk/nextjs/preview';

export default function Layout() {
  return (
    <UIProvider>
      <SignIn path='/sign-in' />
    </UIProvider>
  );
}

// app/sign-in/[[...sign-in]]/page.tsx
export default function Page() {
  return null;
}
```

From `@clerk/react/preview`, it keeps the open screen in memory by default, so the URL does not change. Pass `routing='path'` and `path` to keep the open screen in the URL's pathname.

Keep the existing `<SignIn />` if your users sign in with a passkey, an email link, an enterprise connection, a Web3 wallet, or a phone number as their identifier, or if you combine sign-in and sign-up in one flow. The preview doesn't support those yet.
