'use client';

import { UIProvider, OAuthDeviceVerification } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <OAuthDeviceVerification fallback={<p>device-verification-loading</p>} />
    </UIProvider>
  );
}
