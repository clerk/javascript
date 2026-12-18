import type { UserJSON, Web3Strategy } from '@clerk/shared/types';
import { act, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../../__tests__/async';
import { demandReverificationOnce, holdRequests, serveFapi } from '../../../../__tests__/feature/fake-fapi';
import { fapiVerification, fapiWeb3Wallet } from '../../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { click, press, query, sleep, type } from '../../../../__tests__/testing';
import { UserProfileWeb3WalletsSection } from '../user-profile-web3-wallets-section';
import { signedInWallets } from './user-profile-web3-wallets.fixtures';

async function renderWallets(wallets: UserJSON['web3_wallets'] = []) {
  const fapi = serveFapi(
    signedInWallets(
      ['web3_metamask_signature', 'web3_coinbase_wallet_signature'],
      { web3_wallets: wallets },
      { verification: { secrets: { password: 'hunter2' } } },
    ),
  );
  return { fapi, ...(await renderWithClerk(<UserProfileWeb3WalletsSection />)) };
}

function savedWallet(id: string, address: string, strategy: Web3Strategy = 'web3_metamask_signature') {
  return fapiWeb3Wallet({
    id,
    web3_wallet: address,
    verification: fapiVerification(strategy, { status: 'unverified' }),
  });
}

describe('Web3 wallet selection races', () => {
  it.each(['matching', 'null strategy', 'unrelated'] as const)(
    'handles a %s saved wallet published during account selection',
    async kind => {
      const selection = deferred<string[]>();
      const request = vi.fn(({ method }: { method: string }) =>
        method === 'eth_requestAccounts' ? selection.promise : Promise.resolve('signature'),
      );
      vi.stubGlobal('ethereum', { request });
      const { clerk, fapi } = await renderWallets();
      const creation = holdRequests('post', '/v1/me/web3_wallets');
      await click(query.button('Connect MetaMask'));
      await waitFor(() => expect(request).toHaveBeenCalledWith({ method: 'eth_requestAccounts' }));
      const session = fapi.client.sessions[0];
      if (!session || !clerk.user) {
        throw new Error('Missing user');
      }
      session.user.web3_wallets = [savedWallet('published_wallet', kind === 'unrelated' ? '0x1234' : '0xAbCd')];
      if (kind === 'null strategy' && session.user.web3_wallets[0]?.verification) {
        session.user.web3_wallets[0].verification.strategy = null;
      }
      await act(() => clerk.user?.reload());
      if (kind !== 'null strategy') {
        expect(query.button.maybe('Connect MetaMask')).toBeNull();
      }
      selection.resolve(['0xabcd']);
      if (kind !== 'unrelated') {
        await waitFor(() =>
          expect(fapi.client.sessions[0]?.user.web3_wallets[0]?.verification?.status).toBe('verified'),
        );
      } else {
        await waitFor(() => expect(query.button('Manage MetaMask')).toBeEnabled());
        await waitFor(() => expect(query.alert()).toHaveTextContent('This wallet provider is unavailable.'));
        expect(request).toHaveBeenCalledTimes(1);
        expect(fapi.client.sessions[0]?.user.web3_wallets[0]?.verification?.status).toBe('unverified');
      }
      expect(fapi.client.sessions[0]?.user.web3_wallets.map(wallet => wallet.id)).toEqual(['published_wallet']);
      expect(creation.requests).toHaveLength(0);
      creation.release();
    },
  );

  it('verifies the selected saved resource among multiple wallets and providers sharing an address', async () => {
    const request = vi.fn(({ method }: { method: string }) =>
      Promise.resolve(method === 'eth_requestAccounts' ? ['0xAbCd'] : 'signature'),
    );
    vi.stubGlobal('ethereum', { request });
    const { fapi } = await renderWallets([
      savedWallet('first', '0x1234'),
      savedWallet('target', '0xabcd'),
      savedWallet('coinbase', '0xABCD', 'web3_coinbase_wallet_signature'),
    ]);
    const creation = holdRequests('post', '/v1/me/web3_wallets');
    await click(query.button.all('Manage MetaMask')[1]);
    await click(query.menuitem('Verify'));
    await waitFor(() =>
      expect(
        fapi.client.sessions[0]?.user.web3_wallets.find(wallet => wallet.id === 'target')?.verification?.status,
      ).toBe('verified'),
    );
    expect(
      fapi.client.sessions[0]?.user.web3_wallets
        .filter(wallet => wallet.verification?.status === 'unverified')
        .map(wallet => wallet.id),
    ).toEqual(['first', 'coinbase']);
    expect(creation.requests).toHaveLength(0);
    creation.release();
  });

  it('blocks removal from the closing menu while verification is pending', async () => {
    const selection = deferred<string[]>();
    const request = vi.fn(() => selection.promise);
    vi.stubGlobal('ethereum', { request });
    const { fapi } = await renderWallets([savedWallet('saved_wallet', '0xabcd')]);
    await click(query.button('Manage MetaMask'));
    const remove = query.menuitem('Remove wallet');
    const popup = remove.closest('.cl-menu-popup');
    if (!(popup instanceof HTMLElement)) {
      throw new Error('Missing menu popup');
    }
    await waitFor(() => expect(popup).not.toHaveAttribute('data-starting-style'));
    await Promise.all(popup.getAnimations().map(animation => animation.finished));
    expect(getComputedStyle(popup).opacity).toBe('1');
    popup.style.setProperty('transition-duration', '10s', 'important');
    await click(query.menuitem('Verify'));
    expect(request).toHaveBeenCalledWith({ method: 'eth_requestAccounts' });
    expect(popup).toHaveAttribute('data-ending-style');
    expect(remove).toBeInTheDocument();
    const bounds = remove.getBoundingClientRect();
    const target = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    if (!(target instanceof HTMLElement)) {
      throw new Error('Missing pointer target');
    }
    await click(target);
    expect(query.alertdialog.maybe()).toBeNull();
    expect(fapi.client.sessions[0]?.user.web3_wallets).toHaveLength(1);
    selection.reject(new Error('User rejected the request.'));
    await waitFor(() => expect(query.alert()).toBeInTheDocument());
  });

  it.each(['verify', 'connect'] as const)(
    'blocks wallet removal during %s and restores it after settling',
    async action => {
      const selection = deferred<string[]>();
      const signature = deferred<string>();
      const request = vi.fn(({ method }: { method: string }) =>
        method === 'eth_requestAccounts' ? selection.promise : signature.promise,
      );
      vi.stubGlobal('ethereum', { request });
      const wallets = [savedWallet('other_wallet', '0x1234', 'web3_coinbase_wallet_signature')];
      if (action === 'verify') {
        wallets.push(savedWallet('saved_wallet', '0xabcd'));
      }
      const { fapi } = await renderWallets(wallets);
      if (action === 'verify') {
        await click(query.button('Manage MetaMask'));
        await click(query.menuitem('Verify'));
      } else {
        await click(query.button('Connect MetaMask'));
      }
      await waitFor(() => expect(request).toHaveBeenCalledWith({ method: 'eth_requestAccounts' }));
      await waitFor(() => expect(query.menu.maybe()).toBeNull());
      const otherTrigger = query.button('Manage Coinbase Wallet');
      expect(otherTrigger).toHaveAttribute('aria-disabled', 'true');
      await click(otherTrigger);
      expect(query.menu.maybe()).toBeNull();

      selection.resolve(['0xabcd']);
      await waitFor(() => expect(request).toHaveBeenCalledWith({ method: 'personal_sign', params: expect.any(Array) }));
      expect(query.text('Verifying')).toBeInTheDocument();
      const pendingWallet = fapi.client.sessions[0]?.user.web3_wallets.find(wallet => wallet.web3_wallet === '0xabcd');
      expect(pendingWallet).toBeDefined();
      for (const trigger of query.button.all(/^Manage /)) {
        expect(trigger).toHaveAttribute('aria-disabled', 'true');
        await click(trigger);
        trigger.focus();
        expect(trigger).toHaveFocus();
        await press.Enter();
        await press.Space();
        await press.ArrowDown();
        await sleep();
        expect(query.menu.maybe()).toBeNull();
      }
      expect(query.alertdialog.maybe()).toBeNull();
      expect(fapi.client.sessions[0]?.user.web3_wallets).toHaveLength(2);

      if (action === 'verify') {
        signature.resolve('signature');
        await waitFor(() =>
          expect(
            fapi.client.sessions[0]?.user.web3_wallets.find(wallet => wallet.id === pendingWallet?.id)?.verification
              ?.status,
          ).toBe('verified'),
        );
      } else {
        signature.reject(new Error('User rejected the request.'));
        await waitFor(() => expect(query.alert()).toHaveTextContent('Something went wrong. Please try again.'));
        expect(
          fapi.client.sessions[0]?.user.web3_wallets.find(wallet => wallet.id === pendingWallet?.id)?.verification
            ?.status,
        ).toBe('unverified');
      }
      await waitFor(() => expect(query.button('Manage MetaMask')).not.toHaveAttribute('aria-disabled', 'true'));
      expect(fapi.client.sessions[0]?.user.web3_wallets.map(wallet => wallet.id)).toContain(pendingWallet?.id);
      await click(query.button('Manage MetaMask'));
      await click(query.menuitem('Remove wallet'));
      await click(within(query.alertdialog()).getByRole('button', { name: 'Remove' }));
      await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
      expect(fapi.client.sessions[0]?.user.web3_wallets.map(wallet => wallet.id)).toEqual(['other_wallet']);
    },
  );

  it('returns focus to the saved row after creation reverification and retries the rejected signature', async () => {
    const signature = deferred<string>();
    const request = vi.fn(({ method }: { method: string }) =>
      method === 'eth_requestAccounts' ? Promise.resolve(['0xabcd']) : signature.promise,
    );
    vi.stubGlobal('ethereum', { request });
    const { fapi } = await renderWallets();
    demandReverificationOnce('/v1/me/web3_wallets');
    await click(query.button('Connect MetaMask'));
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await waitFor(() => expect(query.button('Manage MetaMask')).toHaveFocus());
    signature.reject(new Error('User rejected the request.'));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Something went wrong. Please try again.'));
    request.mockImplementation(({ method }) =>
      Promise.resolve(method === 'eth_requestAccounts' ? ['0xabcd'] : 'signature'),
    );
    const creation = holdRequests('post', '/v1/me/web3_wallets');
    await click(query.button('Manage MetaMask'));
    await click(query.menuitem('Verify'));
    await waitFor(() => expect(fapi.client.sessions[0]?.user.web3_wallets[0]?.verification?.status).toBe('verified'));
    expect(fapi.client.sessions[0]?.user.web3_wallets).toHaveLength(1);
    expect(creation.requests).toHaveLength(0);
    creation.release();
  });
});
