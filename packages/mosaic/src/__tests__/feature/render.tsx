import { Clerk } from '@clerk/clerk-js';
import { ClerkContextProvider } from '@clerk/shared/react';
import { act, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';

import type { MosaicProfile } from '../../features/profile-pages/use-mosaic-profile';
import type { MosaicExperimental } from '../../hooks/use-mosaic-experimental';
import type { MosaicLocalization } from '../../localization';
import { MosaicProvider } from '../../mosaic-provider';
import { publishableKey } from './fake-fapi';

interface ClientClass {
  clearInstance: () => void;
}

let Client: ClientClass | undefined;

interface RenderWithClerkOptions {
  loadOptions?: Parameters<Clerk['load']>[0];
  localization?: MosaicLocalization;
  experimental?: MosaicExperimental;
  profile?: MosaicProfile;
}

export async function renderWithClerk(
  ui: ReactElement,
  { loadOptions, localization, experimental, profile }: RenderWithClerkOptions = {},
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
      ...loadOptions,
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
