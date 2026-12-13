import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../../__tests__/async';
import type { ReverificationController } from '../../../reverification';
import { useUserProfileWeb3WalletsController } from '../user-profile-web3-wallets-section.controller';
import type {
  ReadyWeb3WalletsModel,
  UserProfileWeb3Provider,
  UserProfileWeb3Wallet,
} from '../user-profile-web3-wallets-section.types';

const providers = [
  { id: 'web3_metamask_signature', provider: 'MetaMask' },
  { id: 'web3_solana_signature', provider: 'Solana', walletPicker: 'solana' },
] satisfies UserProfileWeb3Provider[];

const idleReverification = { status: 'idle', visible: false } satisfies ReverificationController;

function pendingRowId(controller: ReturnType<typeof useUserProfileWeb3WalletsController>) {
  return [...controller.wallets, ...controller.availableProviders].find(row => row.isPending)?.id;
}

describe('Web3 connection controller', () => {
  it('does not move an address-phase connection to a different provider with the same address', async () => {
    const pending = deferred<void>();
    const connect = vi.fn<ReadyWeb3WalletsModel['connect']>((_strategy, _name, onTarget) => {
      onTarget?.({ kind: 'address', address: '0xabcd' });
      return pending.promise;
    });
    const { result } = renderHook(() =>
      useUserProfileWeb3WalletsController({
        removeReverification: idleReverification,
        setPrimaryReverification: idleReverification,
        createReverification: idleReverification,
        wallets: [
          {
            id: 'coinbase',
            address: '0xAbCd',
            providerId: 'web3_coinbase_wallet_signature',
            isVerified: true,
          },
        ],
        availableProviders: [providers[0]],
        connect,
        verify: vi.fn(),
        setPrimary: vi.fn(),
        remove: vi.fn(),
      }),
    );

    act(() => {
      void result.current.onConnect('web3_metamask_signature');
    });
    expect(pendingRowId(result.current)).toBe('web3_metamask_signature');
    await act(async () => {
      pending.reject(new Error('Rejected'));
      await pending.promise.catch(() => undefined);
    });
    expect(result.current.wallets[0]?.primaryError).toBeUndefined();
    expect(result.current.availableProviders[0]?.connectError).toBe('Something went wrong. Please try again.');
  });

  it('does not move a later primary update to the previous connection target', async () => {
    const connect = vi.fn<ReadyWeb3WalletsModel['connect']>(async (_strategy, _name, onTarget) => {
      onTarget?.({ kind: 'wallet', id: 'target' });
      throw new Error('Signature rejected');
    });
    const primary = deferred<void>();
    const setPrimary = vi.fn(() => primary.promise);
    const { result } = renderHook(() =>
      useUserProfileWeb3WalletsController({
        removeReverification: idleReverification,
        createReverification: idleReverification,
        wallets: [
          { id: 'target', address: '0x1234', isVerified: false, canVerify: true },
          { id: 'other', address: '0xabcd', isVerified: true },
        ],
        availableProviders: [providers[0]],
        connect,
        verify: vi.fn(),
        setPrimary,
        remove: vi.fn(),
        setPrimaryReverification: idleReverification,
      }),
    );

    await act(async () => {
      await result.current.onConnect('web3_metamask_signature');
    });
    expect(result.current.wallets[0]?.verifyError).toBe('Something went wrong. Please try again.');
    act(() => {
      void result.current.onSetPrimary('other');
    });
    expect(pendingRowId(result.current)).toBe('other');
    await act(async () => {
      primary.reject(new Error('Primary rejected'));
      await primary.promise.catch(() => undefined);
    });
    expect(result.current.wallets[1]?.primaryError).toBe('Something went wrong. Please try again.');
    expect(result.current.wallets[0]?.verifyError).toBeUndefined();
  });

  it('keeps a verification failure with its action when capability disappears', async () => {
    const pending = deferred<void>();
    const { result, rerender } = renderHook(
      ({ canVerify }) =>
        useUserProfileWeb3WalletsController({
          removeReverification: idleReverification,
          setPrimaryReverification: idleReverification,
          createReverification: idleReverification,
          wallets: [{ id: 'target', address: '0xabcd', isVerified: false, canVerify }],
          availableProviders: [],
          connect: vi.fn(),
          verify: () => pending.promise,
          setPrimary: vi.fn(),
        }),
      { initialProps: { canVerify: true } },
    );
    act(() => {
      void result.current.onVerify('target');
    });
    rerender({ canVerify: false });
    await act(async () => {
      pending.reject(new Error('Rejected'));
      await pending.promise.catch(() => undefined);
    });
    expect(result.current.wallets[0]?.verifyError).toBe('Something went wrong. Please try again.');
    expect(result.current.wallets[0]?.primaryError).toBeUndefined();
  });

  it('does not assign an address-phase action to ambiguous duplicate wallets', async () => {
    const pending = deferred<void>();
    const connect: ReadyWeb3WalletsModel['connect'] = (_strategy, _name, onTarget) => {
      onTarget?.({ kind: 'address', address: '0xabcd' });
      return pending.promise;
    };
    const { result } = renderHook(() =>
      useUserProfileWeb3WalletsController({
        removeReverification: idleReverification,
        setPrimaryReverification: idleReverification,
        createReverification: idleReverification,
        wallets: ['first', 'second'].map(id => ({
          id,
          address: '0xAbCd',
          providerId: 'web3_metamask_signature',
          isVerified: false,
          canVerify: true,
        })),
        availableProviders: [providers[0]],
        connect,
        verify: vi.fn(),
        setPrimary: vi.fn(),
      }),
    );
    act(() => {
      void result.current.onConnect('web3_metamask_signature');
    });
    expect(pendingRowId(result.current)).toBe('web3_metamask_signature');
    await act(async () => {
      pending.resolve();
      await pending.promise;
    });
  });

  it('keeps the accepted owner when another action is blocked in the same render', async () => {
    const pending = deferred<void>();
    const connect: ReadyWeb3WalletsModel['connect'] = (_strategy, _name, onTarget) => {
      onTarget?.({ kind: 'wallet', id: 'target' });
      return Promise.reject(new Error('Rejected'));
    };
    const verify = vi.fn(() => pending.promise);
    const setPrimary = vi.fn();
    const { result } = renderHook(() =>
      useUserProfileWeb3WalletsController({
        removeReverification: idleReverification,
        setPrimaryReverification: idleReverification,
        createReverification: idleReverification,
        wallets: [
          { id: 'target', address: '0xabcd', isVerified: false, canVerify: true },
          { id: 'other', address: '0x1234', isVerified: true },
        ],
        availableProviders: [providers[0]],
        connect,
        verify,
        setPrimary,
      }),
    );
    await act(async () => {
      await result.current.onConnect('web3_metamask_signature');
    });
    act(() => {
      void result.current.onVerify('target');
      void result.current.onSetPrimary('other');
      void result.current.onConnect('web3_metamask_signature');
    });
    expect(pendingRowId(result.current)).toBe('target');
    expect(setPrimary).not.toHaveBeenCalled();
    await act(async () => {
      pending.reject(new Error('Retry rejected'));
      await pending.promise.catch(() => undefined);
    });
    expect(result.current.wallets[0]?.verifyError).toBe('Something went wrong. Please try again.');
    expect(result.current.wallets[1]?.primaryError).toBeUndefined();
  });

  it.each(providers)('moves pending and failure to the exact published $provider wallet', async provider => {
    const signature = deferred<void>();
    let reportTarget: Parameters<ReadyWeb3WalletsModel['connect']>[2];
    const connect = vi.fn<ReadyWeb3WalletsModel['connect']>((_strategy, _walletName, onTarget) => {
      reportTarget = onTarget;
      return signature.promise;
    });
    const address = provider.walletPicker === 'solana' ? 'SolanaAbCd' : '0xAbCd';
    const otherAddress = provider.walletPicker === 'solana' ? 'Solanaabcd' : '0x1234';
    const wallets: UserProfileWeb3Wallet[] = [
      { id: 'other', address: otherAddress, isVerified: false, canVerify: true },
      { id: 'target', address, providerId: provider.id, isVerified: false, canVerify: true },
    ];
    const { result } = renderHook(() =>
      useUserProfileWeb3WalletsController({
        removeReverification: idleReverification,
        setPrimaryReverification: idleReverification,
        createReverification: idleReverification,
        wallets,
        availableProviders: [provider],
        connect,
        verify: vi.fn(),
        setPrimary: vi.fn(),
        remove: vi.fn(),
      }),
    );

    if (provider.walletPicker === 'solana') {
      await act(async () => {
        await result.current.onConnect(provider.id);
      });
      act(() => {
        void result.current.connectSolana('Selected Solana');
      });
      act(() => {
        void result.current.connectSolana('Ignored Solana');
      });
      expect(result.current.pendingWalletName).toBe('Selected Solana');
    } else {
      act(() => {
        void result.current.onConnect(provider.id);
      });
    }
    expect(connect).toHaveBeenCalledOnce();
    act(() => {
      reportTarget?.({
        kind: 'address',
        address: provider.walletPicker === 'solana' ? address : address.toLowerCase(),
      });
    });
    expect(pendingRowId(result.current)).toBe('target');

    act(() => reportTarget?.({ kind: 'wallet', id: 'target' }));

    await act(async () => {
      signature.reject(new Error('Signature rejected'));
      await signature.promise.catch(() => undefined);
    });
    expect(pendingRowId(result.current)).toBeUndefined();
    expect(result.current.wallets[1]?.verifyError).toBe('Something went wrong. Please try again.');
    expect(result.current.wallets[0]?.verifyError).toBeUndefined();
  });
});
