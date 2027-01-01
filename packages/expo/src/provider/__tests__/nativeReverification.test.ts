import type { ReverificationResult, SignedInSessionResource } from '@clerk/shared/types';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { SyncableClerk } from '../nativeClientSync';

vi.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  Platform: { OS: 'ios' },
}));

const session = { id: 'sess_1' } as SignedInSessionResource;

function cancelled() {
  return Object.assign(new Error('The user closed reverification before verifying their identity.'), {
    code: 'E_REVERIFICATION_CANCELLED',
  });
}

function fakeClerk(overrides: Partial<SyncableClerk> = {}): SyncableClerk {
  return {
    client: { id: 'client_1', lastActiveSessionId: 'sess_1', signedInSessions: [session] },
    session,
    addListener: () => () => undefined,
    setActive: vi.fn().mockResolvedValue(undefined),
    updateClient: vi.fn(),
    handleUnauthenticated: vi.fn(),
    __internal_openReverification: vi.fn(),
    ...overrides,
  } as unknown as SyncableClerk;
}

function open(clerk: SyncableClerk, level?: 'first_factor' | 'second_factor' | 'multi_factor') {
  return new Promise<'verified' | 'cancelled'>(resolve => {
    clerk.__internal_openReverification?.({
      level,
      afterVerification: () => resolve('verified'),
      afterVerificationCancelled: () => resolve('cancelled'),
    });
  });
}

function verificationResult(clerk: SyncableClerk) {
  return new Promise<ReverificationResult | undefined>((resolve, reject) => {
    clerk.__internal_openReverification?.({
      level: 'first_factor',
      afterVerification: resolve,
      afterVerificationCancelled: () => reject(new Error('cancelled')),
    });
  });
}

async function loadEngine() {
  return import('../nativeClientSync');
}

describe('attachNativeReverification', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
    vi.stubGlobal('__DEV__', true);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('asks native to reverify at the requested level and reactivates the session before the retry', async () => {
    const { attachNativeReverification } = await loadEngine();
    const clerk = fakeClerk();
    const reverify = vi.fn().mockResolvedValue(undefined);
    attachNativeReverification(clerk, reverify);

    await expect(open(clerk, 'multi_factor')).resolves.toBe('verified');

    expect(reverify).toHaveBeenCalledWith('multi_factor');
    expect(clerk.setActive).toHaveBeenCalledWith({ session });
    expect(vi.mocked(clerk.setActive).mock.invocationCallOrder[0]).toBeGreaterThan(
      reverify.mock.invocationCallOrder[0],
    );
  });

  test('passes a password reset from the native sheet to the retry', async () => {
    const { attachNativeReverification } = await loadEngine();
    const clerk = fakeClerk();
    const passwordReset = { newPassword: 'new-password', signOutOfOtherSessions: true };
    attachNativeReverification(clerk, vi.fn().mockResolvedValue({ passwordReset }));

    await expect(verificationResult(clerk)).resolves.toEqual({ passwordReset });
  });

  test('reports no password reset when the user verified without one', async () => {
    const { attachNativeReverification } = await loadEngine();
    const clerk = fakeClerk();
    attachNativeReverification(clerk, vi.fn().mockResolvedValue({}));

    await expect(verificationResult(clerk)).resolves.toEqual({ passwordReset: undefined });
  });

  test('passes no level when FAPI named none, so native asks for a second factor', async () => {
    const { attachNativeReverification } = await loadEngine();
    const clerk = fakeClerk();
    const reverify = vi.fn().mockResolvedValue(undefined);
    attachNativeReverification(clerk, reverify);

    await open(clerk);

    expect(reverify).toHaveBeenCalledWith(null);
  });

  test('cancels quietly when the user closes the native sheet', async () => {
    const { attachNativeReverification } = await loadEngine();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const clerk = fakeClerk();
    attachNativeReverification(clerk, vi.fn().mockRejectedValue(cancelled()));

    await expect(open(clerk, 'second_factor')).resolves.toBe('cancelled');

    expect(clerk.setActive).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  test('cancels with a warning when native cannot reverify', async () => {
    const { attachNativeReverification } = await loadEngine();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const clerk = fakeClerk();
    const failure = Object.assign(new Error('No window'), { code: 'E_REVERIFICATION_FAILED' });
    attachNativeReverification(clerk, vi.fn().mockRejectedValue(failure));

    await expect(open(clerk, 'second_factor')).resolves.toBe('cancelled');

    expect(warn).toHaveBeenCalledWith('Clerk: Failed to reverify with the native Clerk SDK.', failure);
  });

  test('reactivates the current resource for the verified session', async () => {
    const { attachNativeReverification } = await loadEngine();
    const clerk = fakeClerk();
    const refreshed = { id: 'sess_1', lastActiveOrganizationId: 'org_2' } as unknown as SignedInSessionResource;
    attachNativeReverification(
      clerk,
      vi.fn().mockImplementation(() => {
        clerk.client = { ...clerk.client, signedInSessions: [refreshed] } as SyncableClerk['client'];
        return Promise.resolve();
      }),
    );

    await expect(open(clerk, 'second_factor')).resolves.toBe('verified');

    expect(clerk.setActive).toHaveBeenCalledWith({ session: refreshed });
  });

  test('cancels without changing the active session when the verified session is gone', async () => {
    const { attachNativeReverification } = await loadEngine();
    const clerk = fakeClerk();
    attachNativeReverification(
      clerk,
      vi.fn().mockImplementation(() => {
        clerk.client = { ...clerk.client, signedInSessions: [{ id: 'sess_2' }] } as SyncableClerk['client'];
        return Promise.resolve();
      }),
    );

    await expect(open(clerk, 'second_factor')).resolves.toBe('cancelled');

    expect(clerk.setActive).not.toHaveBeenCalled();
  });

  test('cancels when reactivating the session fails after the user verified', async () => {
    const { attachNativeReverification } = await loadEngine();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const failure = new TypeError('Network request failed');
    const clerk = fakeClerk({ setActive: vi.fn().mockRejectedValue(failure) });
    attachNativeReverification(clerk, vi.fn().mockResolvedValue(undefined));

    await expect(open(clerk, 'second_factor')).resolves.toBe('cancelled');

    expect(warn).toHaveBeenCalledWith('Clerk: Failed to refresh the session after reverification.', failure);
  });

  test('restores the original handler when detached', async () => {
    const { attachNativeReverification } = await loadEngine();
    const clerk = fakeClerk();
    const original = clerk.__internal_openReverification;

    const detach = attachNativeReverification(clerk, vi.fn());
    expect(clerk.__internal_openReverification).not.toBe(original);
    detach();

    expect(clerk.__internal_openReverification).toBe(original);
  });
});
