'use client';

import { UIProvider, UserProfile } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <UserProfile customPages={[{ label: 'Custom page', path: 'custom-page', content: <p>custom-page-content</p> }]} />
    </UIProvider>
  );
}
