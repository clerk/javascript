'use client';

import { UIProvider, GoogleOneTap } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <p>google-one-tap-page</p>
      <GoogleOneTap />
    </UIProvider>
  );
}
