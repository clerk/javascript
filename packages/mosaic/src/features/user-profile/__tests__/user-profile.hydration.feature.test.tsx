import { Clerk } from '@clerk/clerk-js';
import { ClerkContextProvider } from '@clerk/shared/react';
import { act, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { publishableKey } from '../../../__tests__/feature/fake-fapi';
import { MosaicProvider } from '../../../mosaic-provider';
import { UserProfile } from '../user-profile';

function app(clerk: Clerk) {
  return (
    <ClerkContextProvider
      clerk={clerk}
      clerkStatus={clerk.status}
    >
      <MosaicProvider>
        <UserProfile />
      </MosaicProvider>
    </ClerkContextProvider>
  );
}

describe('UserProfile hydration', () => {
  it('hydrates server markup on a page opened from an emailed verification link', async () => {
    const clerk = new Clerk(publishableKey());
    const container = document.createElement('div');
    document.body.append(container);
    container.innerHTML = renderToString(app(clerk));

    const original = window.location.href;
    window.history.replaceState(null, '', '?__clerk_mosaic_user_profile=verify&__clerk_status=verified');
    const recoverable = vi.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    onTestFinished(() => {
      root?.unmount();
      container.remove();
      window.history.replaceState(null, '', original);
    });

    await act(() => {
      root = hydrateRoot(container, app(clerk), { onRecoverableError: recoverable });
    });

    expect(recoverable).not.toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('Hydration failed') }),
      expect.anything(),
    );
    expect(await screen.findByRole('heading', { name: 'Successfully verified email' })).toBeInTheDocument();
  });
});
