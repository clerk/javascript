---
'@clerk/mosaic': minor
'@clerk/nextjs': minor
'@clerk/react': minor
---

Export `SignIn` and its `SignInProps` type from `@clerk/nextjs/preview` and `@clerk/react/preview`.

It works with these settings:

- Identifiers: email address and username
- First factors: password, email code and SMS code
- Social connections, including custom ones
- Second factors: authenticator app, SMS code, email code and backup code
- Password reset by email code or SMS code, and the check for a new device
- Session tasks: choose an organization, reset password and set up two-step verification
- Sign-up modes: public, restricted and waitlist

Keep the existing `<SignIn />` if your app uses any of these, which the preview doesn't support yet:

- A phone number as an identifier
- Passkeys or email links, as a first or second factor
- Enterprise connections or Web3 wallets
- Invitation or sign-in token links, which carry `__clerk_ticket`
- Sign-in and sign-up in one flow. The existing `<SignIn />` does this when `signInUrl` is a path in your app and `signUpUrl` isn't set, unless sign-up is restricted.
- The Pages Router or a `basePath`, with Next.js

A Protect challenge during sign-in shows in the existing Clerk UI, so keep that UI loaded if you use Protect.

From `@clerk/nextjs/preview`, it uses path routing under the `path` you pass, so it needs a catch-all route there. Render it from that route's `layout.tsx`, with a `page.tsx` that renders nothing.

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
