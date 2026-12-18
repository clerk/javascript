'use client';

import { SignIn, UIProvider } from '@clerk/nextjs/preview';

export default function Layout() {
  return (
    <UIProvider>
      <SignIn
        path='/preview-sign-in'
        fallback={<>Loading sign in</>}
      />
    </UIProvider>
  );
}
