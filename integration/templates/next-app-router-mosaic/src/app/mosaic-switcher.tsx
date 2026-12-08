'use client';

import { Switcher, UIProvider } from '@clerk/nextjs/preview';

export function MosaicSwitcher() {
  return (
    <UIProvider experimental={{ newProfiles: true }}>
      <Switcher />
    </UIProvider>
  );
}
