'use client';

import { Switcher, UIProvider } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider
      experimental={{ newProfiles: true }}
      profile={{
        userProfileProps: {
          customPages: [{ label: 'Custom page', path: 'custom-page', content: <p>custom-page-content</p> }],
        },
      }}
    >
      <Switcher customMenuItems={[{ id: 'custom-link', label: 'Custom link', href: '/custom/link-target' }]} />
    </UIProvider>
  );
}
