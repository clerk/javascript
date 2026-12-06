'use client';

import { UIProvider, OAuthConsent } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <OAuthConsent fallback={<p>consent-loading</p>} />
    </UIProvider>
  );
}
