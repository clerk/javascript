import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useOAuthDeviceVerificationController } from '../oauth-device-verification.controller';
import { oauthDeviceVerificationMessages } from '../oauth-device-verification.messages';
import type { OAuthDeviceVerificationReadyModel } from '../oauth-device-verification.types';

const model: OAuthDeviceVerificationReadyModel = {
  status: 'ready',
  initialUserCode: 'BFWSZBZM',
  identifier: 'jane@example.com',
  applicationName: 'Acme',
  renderBranding: true,
  lookup: () =>
    Promise.resolve({
      status: 'pending',
      oauthApplicationName: 'TV App',
      scopes: [],
      organizations: [],
      defaultOrganizationId: null,
    }),
  approve: () => Promise.reject(new TypeError('Failed to fetch')),
  deny: () => Promise.resolve(),
};

describe('useOAuthDeviceVerificationController', () => {
  it('logs an approve that fails without a Clerk error once', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderHook(() => useOAuthDeviceVerificationController(model, oauthDeviceVerificationMessages));
    await waitFor(() => expect(result.current.step).toBe('confirmation'));

    act(() => result.current.confirmation?.onApprove());

    await waitFor(() => expect(result.current.step).toBe('error'));
    expect(log).toHaveBeenCalledOnce();
  });
});
