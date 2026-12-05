'use client';

import { UIProvider, OrganizationSwitcher } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider
      experimental={{ newProfiles: true }}
      profile={{
        organizationProfileProps: {
          customPages: [{ label: 'Custom page', path: 'custom-page', content: <p>custom-page-content</p> }],
        },
      }}
    >
      <OrganizationSwitcher
        customMenuItems={[{ id: 'custom-link', label: 'Custom link', href: '/custom/link-target' }]}
      />
    </UIProvider>
  );
}
