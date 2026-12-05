'use client';

import { UIProvider, OrganizationProfile } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <OrganizationProfile
        customPages={[{ label: 'Custom page', path: 'custom-page', content: <p>custom-page-content</p> }]}
      />
    </UIProvider>
  );
}
