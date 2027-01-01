import { cleanup, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { invalidateCacheAction, loadServerActionsModule } = vi.hoisted(() => {
  let attempts = 0;
  return {
    invalidateCacheAction: vi.fn(),
    loadServerActionsModule: vi.fn(() => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('Loading chunk failed');
      }
    }),
  };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}));

vi.mock('@clerk/react/internal', () => ({
  InternalClerkProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../../server-actions', () => {
  loadServerActionsModule();
  return { invalidateCacheAction };
});

vi.mock('../ClerkScripts', () => ({ ClerkScripts: () => null }));

vi.mock('../../../utils/router-telemetry', () => ({ RouterTelemetry: () => null }));

vi.mock('../../../utils/feature-flags', () => ({ canUseKeyless: false }));

import { ClientClerkProvider } from '../ClerkProvider';

describe('ClientClerkProvider server actions loading', () => {
  afterEach(() => {
    cleanup();
  });

  it('starts loading the server actions on mount and retries after a failed load', async () => {
    expect(loadServerActionsModule).not.toHaveBeenCalled();

    render(
      <ClientClerkProvider publishableKey='pk_test_Y2xlcmsuZXhhbXBsZS5jb20k'>
        <div />
      </ClientClerkProvider>,
    );

    await vi.waitFor(() => expect(loadServerActionsModule).toHaveBeenCalledTimes(1));
    expect(invalidateCacheAction).not.toHaveBeenCalled();

    invalidateCacheAction.mockResolvedValue(undefined);
    await expect(window.__internal_onBeforeSetActive()).resolves.toBeUndefined();

    expect(loadServerActionsModule).toHaveBeenCalledTimes(2);
    expect(invalidateCacheAction).toHaveBeenCalledTimes(1);
  });
});
