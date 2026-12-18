import { Clerk } from '@clerk/clerk-js';
import { ClerkContextProvider } from '@clerk/shared/react';
import { act, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { onTestFinished, vi } from 'vitest';

import type { MosaicProfile } from '../../features/profile-pages/profile-pages.types';
import type { MosaicExperimental } from '../../hooks/use-mosaic-experimental';
import type { MosaicLocalization } from '../../localization';
import { MosaicProvider } from '../../mosaic-provider';
import { deferred } from '../async';
import { publishableKey } from './fake-fapi';

interface ClientClass {
  clearInstance: () => void;
}

let Client: ClientClass | undefined;

export async function renderWithClerk(
  ui: ReactElement,
  options?: Parameters<Clerk['load']>[0],
  localization?: MosaicLocalization,
  experimental?: MosaicExperimental,
  profile?: MosaicProfile,
) {
  Client?.clearInstance();
  const clerk = new Clerk(publishableKey());
  const navigate = vi.fn((_to: string) => Promise.resolve());

  const wrap = (element: ReactElement) => (
    <ClerkContextProvider
      clerk={clerk}
      clerkStatus={clerk.status}
    >
      <MosaicProvider
        localization={localization}
        experimental={experimental}
        profile={profile}
      >
        {element}
      </MosaicProvider>
    </ClerkContextProvider>
  );
  let current = ui;
  const view = render(wrap(current));
  await act(() =>
    clerk.load({
      standardBrowser: false,
      routerPush: to => navigate(to),
      routerReplace: to => navigate(to),
      ...options,
    }),
  );
  Client = clerk.client?.constructor as unknown as ClientClass | undefined;
  view.rerender(wrap(current));

  return {
    ...view,
    clerk,
    navigate,
    rerender: (element: ReactElement) => {
      current = element;
      view.rerender(wrap(current));
    },
  };
}

/** Holds what a framework runs before the session changes, as Next.js clears its router cache, until `release`. */
export function holdBeforeSetActive(): { release: () => void } {
  const gate = deferred<void>();
  const original = window.__internal_onBeforeSetActive;
  window.__internal_onBeforeSetActive = () => gate.promise;
  onTestFinished(() => {
    window.__internal_onBeforeSetActive = original;
  });
  return { release: () => gate.resolve() };
}
