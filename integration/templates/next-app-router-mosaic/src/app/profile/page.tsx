'use client';

import { UIProvider, Profile } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <Profile
        customPages={[{ label: 'Custom page', path: 'custom-page', content: <p>custom-page-content</p> }]}
        organizationProfileProps={{
          customPages: [{ label: 'Team page', path: 'team-page', content: <p>team-page-content</p> }],
        }}
      />
    </UIProvider>
  );
}
