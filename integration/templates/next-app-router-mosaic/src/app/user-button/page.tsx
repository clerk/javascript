'use client';

import { UIProvider, UserButton } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider experimental={{ newProfiles: true }}>
      <UserButton customMenuItems={[{ id: 'custom-link', label: 'Custom link', href: '/custom/link-target' }]} />
    </UIProvider>
  );
}
