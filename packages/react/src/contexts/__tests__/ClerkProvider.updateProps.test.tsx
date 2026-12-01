import { render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ClerkProvider } from '../ClerkProvider';

vi.mock('@clerk/shared/loadClerkJsScript', () => ({
  loadClerkJSScript: vi.fn().mockResolvedValue(null),
  loadClerkUIScript: vi.fn().mockResolvedValue(null),
}));

function stubClerkJs(updateProps: (props: unknown) => Promise<void>) {
  const clerkjs = {
    loaded: false,
    status: 'loading',
    addListener: vi.fn(),
    load: vi.fn(() => {
      clerkjs.loaded = true;
      clerkjs.status = 'ready';
      return Promise.resolve();
    }),
    __internal_updateProps: vi.fn(updateProps),
  };
  (global as any).Clerk = clerkjs;
  (global as any).__internal_ClerkUICtor = vi.fn();
  return clerkjs;
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('ClerkProvider prop sync with clerk-js', () => {
  const unhandledRejections: unknown[] = [];
  const onUnhandledRejection = (reason: unknown) => unhandledRejections.push(reason);

  beforeEach(() => {
    unhandledRejections.length = 0;
    process.on('unhandledRejection', onUnhandledRejection);
  });

  afterEach(() => {
    process.off('unhandledRejection', onUnhandledRejection);
    delete (global as any).Clerk;
    delete (global as any).__internal_ClerkUICtor;
  });

  it('leaves no unhandled rejection when clerk-js cannot apply appearance or localization', async () => {
    const clerkjs = stubClerkJs(() => Promise.reject(new Error('failed_to_load_clerk_ui')));

    const { rerender, unmount } = render(
      <ClerkProvider
        publishableKey='pk_test_XXX'
        appearance={{ variables: { colorPrimary: 'red' } }}
      >
        {null}
      </ClerkProvider>,
    );
    await settle();
    rerender(
      <ClerkProvider
        publishableKey='pk_test_XXX'
        appearance={{ variables: { colorPrimary: 'blue' } }}
        localization={{ locale: 'fr-FR' }}
      >
        {null}
      </ClerkProvider>,
    );
    await settle();
    unmount();

    expect(clerkjs.__internal_updateProps).toHaveBeenCalledTimes(4);
    expect(unhandledRejections).toEqual([]);
  });

  it('passes appearance and localization changes to clerk-js unchanged', async () => {
    const clerkjs = stubClerkJs(() => Promise.resolve());
    const appearance = { variables: { colorPrimary: 'blue' } };
    const localization = { locale: 'fr-FR' };

    const { rerender, unmount } = render(<ClerkProvider publishableKey='pk_test_XXX'>{null}</ClerkProvider>);
    await settle();
    clerkjs.__internal_updateProps.mockClear();
    rerender(
      <ClerkProvider
        publishableKey='pk_test_XXX'
        appearance={appearance}
        localization={localization}
      >
        {null}
      </ClerkProvider>,
    );
    await settle();
    unmount();

    expect(clerkjs.__internal_updateProps).toHaveBeenCalledWith({ appearance });
    expect(clerkjs.__internal_updateProps).toHaveBeenCalledWith({
      options: expect.objectContaining({ localization, appearance }),
    });
    expect(unhandledRejections).toEqual([]);
  });
});
