import type { UserJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import type { WindowAppReadyEventAPI } from '@wallet-standard/core';
import { describe, expect, it, vi } from 'vitest';

import {
  demandReverificationOnce,
  type FakeFapiSeed,
  holdRequests,
  serveFapi,
} from '../../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnterpriseAccount,
  fapiEnvironment,
  fapiSession,
  fapiUser,
  fapiVerification,
  fapiWeb3Wallet,
} from '../../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { registerWallets } from '../../../../__tests__/feature/wallets';
import { click, press, query, render, type } from '../../../../__tests__/testing';
import { Dialog } from '../../../../components/dialog';
import { MosaicProvider } from '../../../../mosaic-provider';
import { UserProfileSolanaWalletView } from '../user-profile-solana-wallet.view';
import { UserProfileWeb3WalletsSection } from '../user-profile-web3-wallets-section';
import { signedInWallets, web3Environment } from './user-profile-web3-wallets.fixtures';

describe('Web3 wallets', () => {
  const walletFactors = ['web3_metamask_signature', 'web3_solana_signature'] as const;

  async function renderWeb3(overrides: Partial<UserJSON> = {}, seed: FakeFapiSeed = {}) {
    const fapi = serveFapi(signedInWallets(walletFactors, overrides, seed));
    await renderWithClerk(<UserProfileWeb3WalletsSection />);
    return fapi;
  }

  it('shows a saved wallet from the signed-in Clerk user', async () => {
    await renderWeb3({ web3_wallets: [fapiWeb3Wallet({ id: 'wallet_1', web3_wallet: '0x1234567890abcdef' })] });

    expect(await query.text.wait('Web3 wallets')).toBeInTheDocument();
    expect(query.text('0x1234...cdef')).toBeInTheDocument();
  });

  it.each(['verified', 'unverified'] as const)(
    'warns about sign-in loss only when removing a verified admin wallet (%s)',
    async status => {
      const address = '0x1234567890abcdef1234567890abcdef12345678';
      await renderWeb3({
        web3_wallets: [
          fapiWeb3Wallet({
            id: 'admin_wallet',
            web3_wallet: address,
            verification: fapiVerification('admin', { status }),
          }),
        ],
      });
      expect(query.text('0x1234...5678')).toBeInTheDocument();
      await click(screen.getByRole('button', { name: `Manage ${address}` }));
      await click(query.menuitem('Remove wallet'));
      const warning = 'You will no longer be able to sign in using this web3 wallet.';
      if (status === 'verified') {
        expect(query.alertdialog()).toHaveTextContent(warning);
      } else {
        expect(query.alertdialog()).not.toHaveTextContent(warning);
      }
    },
  );

  it('shows Verify in the saved wallet menu after a fresh mount', async () => {
    const user = fapiUser({
      id: 'user_1',
      web3_wallets: [
        fapiWeb3Wallet({
          id: 'wallet_1',
          web3_wallet: '0x1234567890abcdef',
          verification: fapiVerification('web3_metamask_signature', { status: 'unverified' }),
        }),
      ],
    });
    serveFapi({
      environment: web3Environment(walletFactors),
      client: fapiClient([fapiSession({ id: 'sess_1', user })]),
    });
    const view = await renderWithClerk(<UserProfileWeb3WalletsSection />);
    expect(query.text('Unverified')).toBeInTheDocument();
    expect(query.button.maybe('Verify MetaMask')).toBeNull();
    expect(query.button.maybe('Connect MetaMask')).toBeNull();
    view.rerender(null);
    view.rerender(<UserProfileWeb3WalletsSection />);
    expect(query.button.maybe('Verify MetaMask')).toBeNull();
    expect(query.button.maybe('Connect MetaMask')).toBeNull();
    await click(query.button('Manage MetaMask'));
    expect(query.menuitem('Verify')).toBeInTheDocument();
    expect(query.menuitem('Remove wallet')).toBeInTheDocument();
    expect(query.menuitem.maybe('Set as primary')).toBeNull();
  });

  it('hides existing wallets when Web3 is disabled in the Clerk environment', async () => {
    const user = fapiUser({
      id: 'user_1',
      web3_wallets: [fapiWeb3Wallet({ id: 'wallet_1', web3_wallet: '0x1234567890abcdef' })],
    });
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user })]) });
    await renderWithClerk(<UserProfileWeb3WalletsSection />);

    expect(query.text.maybe('Web3 wallets')).toBeNull();
    expect(query.button.maybe('Connect MetaMask')).toBeNull();
  });

  it('creates and verifies a MetaMask wallet through Clerk and the injected provider', async () => {
    const request = vi.fn(({ method }: { method: string }) => {
      if (method === 'eth_requestAccounts') {
        return Promise.resolve(['0x1234567890abcdef']);
      }
      if (method === 'personal_sign') {
        return Promise.resolve('signature');
      }
      throw new Error(`Unexpected wallet method: ${method}`);
    });
    vi.stubGlobal('ethereum', { request });
    const fapi = await renderWeb3();

    await click(await query.button.wait('Connect MetaMask'));

    await waitFor(() => expect(fapi.client.sessions[0]?.user.web3_wallets[0]?.verification?.status).toBe('verified'));
    expect(request).toHaveBeenCalledWith({ method: 'eth_requestAccounts' });
    expect(request).toHaveBeenCalledWith({ method: 'personal_sign', params: expect.any(Array) });
    expect(await query.button.wait('Manage MetaMask')).toBeInTheDocument();
    expect(await query.text.wait('Primary')).toBeInTheDocument();
    expect(fapi.client.sessions[0]?.user.primary_web3_wallet_id).toBe(
      fapi.client.sessions[0]?.user.web3_wallets[0]?.id,
    );
  });

  it('verifies the saved Ethereum wallet after signature rejection without creating another', async () => {
    const address = '0xabcdef1234567890';
    let accountRequests = 0;
    let signatureRequests = 0;
    vi.stubGlobal('ethereum', {
      request: vi.fn(({ method }: { method: string }) => {
        if (method === 'eth_requestAccounts') {
          accountRequests += 1;
          return Promise.resolve([accountRequests === 1 ? address : address.toUpperCase().replace('0X', '0x')]);
        }
        if (method === 'personal_sign') {
          signatureRequests += 1;
          return signatureRequests === 1
            ? Promise.reject(new Error('Signature rejected'))
            : Promise.resolve('signature');
        }
        throw new Error(`Unexpected wallet method: ${method}`);
      }),
    });
    const fapi = await renderWeb3();
    const creation = holdRequests('post', '/v1/me/web3_wallets');

    await click(query.button('Connect MetaMask'));
    await waitFor(() => expect(creation.requests).toHaveLength(1));
    creation.release();
    await waitFor(() => expect(query.alert()).toHaveTextContent('Something went wrong. Please try again.'));
    const pendingId = fapi.client.sessions[0]?.user.web3_wallets[0]?.id;
    expect(pendingId).toBeDefined();
    expect(fapi.client.sessions[0]?.user.web3_wallets).toHaveLength(1);

    await click(query.button('Manage MetaMask'));
    await click(query.menuitem('Verify'));

    await waitFor(() => expect(fapi.client.sessions[0]?.user.web3_wallets[0]?.verification?.status).toBe('verified'));
    expect(creation.requests).toHaveLength(1);
    expect(fapi.client.sessions[0]?.user.web3_wallets.map(wallet => wallet.id)).toEqual([pendingId]);
    expect(await query.text.wait('Primary')).toBeInTheDocument();
  });

  it('hides immutable wallet mutations but still permits setting a verified wallet as primary', async () => {
    const environment = web3Environment(walletFactors);
    serveFapi({
      environment: fapiEnvironment({
        user_settings: {
          attributes: {
            ...environment.user_settings.attributes,
            web3_wallet: {
              ...environment.user_settings.attributes.web3_wallet,
              immutable: true,
              first_factors: ['web3_metamask_signature', 'web3_coinbase_wallet_signature'],
            },
          },
        },
      }),
      client: fapiClient([
        fapiSession({
          id: 'sess_1',
          user: fapiUser({
            id: 'user_1',
            web3_wallets: [fapiWeb3Wallet({ id: 'wallet_1', web3_wallet: '0x1234567890abcdef' })],
          }),
        }),
      ]),
    });
    await renderWithClerk(<UserProfileWeb3WalletsSection />);

    expect(query.button.maybe('Connect Coinbase Wallet')).toBeNull();
    await click(query.button('Manage MetaMask'));
    expect(query.menuitem('Set as primary')).toBeInTheDocument();
    expect(query.menuitem.maybe('Remove wallet')).toBeNull();
  });

  it('hides an immutable Web3 section without saved wallets', async () => {
    const environment = web3Environment(walletFactors);
    serveFapi({
      environment: fapiEnvironment({
        user_settings: {
          attributes: {
            ...environment.user_settings.attributes,
            web3_wallet: { ...environment.user_settings.attributes.web3_wallet, immutable: true },
          },
        },
      }),
      client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) })]),
    });
    await renderWithClerk(<UserProfileWeb3WalletsSection />);

    expect(query.group.maybe('Web3 wallets')).toBeNull();
  });

  it('shows a localized fallback when the wallet provider rejects without a message', async () => {
    vi.stubGlobal('ethereum', { request: vi.fn(() => Promise.reject(new Error(''))) });
    serveFapi({
      environment: web3Environment(walletFactors),
      client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) })]),
    });
    await renderWithClerk(
      <MosaicProvider
        localization={{ messages: { userProfile: { web3Wallets: { errors: { generic: 'Connexion impossible.' } } } } }}
      >
        <UserProfileWeb3WalletsSection />
      </MosaicProvider>,
    );

    await click(await query.button.wait('Connect MetaMask'));

    await waitFor(() => expect(query.alert()).toHaveTextContent('Connexion impossible.'));
  });

  it('resolves a missing wallet identifier from the shared error catalog when localization changes', async () => {
    const request = vi.fn(() => Promise.resolve([]));
    vi.stubGlobal('ethereum', { request });
    serveFapi({
      environment: web3Environment(walletFactors),
      client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) })]),
    });
    const section = <UserProfileWeb3WalletsSection />;
    const { rerender } = await renderWithClerk(
      <MosaicProvider localization={{ overrides: { 'errors.web3_missing_identifier': 'Installez un portefeuille.' } }}>
        {section}
      </MosaicProvider>,
    );

    await click(await query.button.wait('Connect MetaMask'));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Installez un portefeuille.'));

    await rerender(
      <MosaicProvider localization={{ overrides: { 'errors.web3_missing_identifier': 'Portefeuille introuvable.' } }}>
        {section}
      </MosaicProvider>,
    );
    expect(query.alert()).toHaveTextContent('Portefeuille introuvable.');
    expect(request).toHaveBeenCalledOnce();

    await rerender(<MosaicProvider>{section}</MosaicProvider>);
    expect(query.alert()).toHaveTextContent('A Web3 Wallet extension cannot be found. Please install one to continue.');
    expect(request).toHaveBeenCalledOnce();
  });

  it('uses the canonical API-code translation for a wallet connection failure', async () => {
    vi.stubGlobal('ethereum', { request: vi.fn(() => Promise.resolve(['0x1234567890abcdef'])) });
    serveFapi({
      environment: web3Environment(walletFactors),
      client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) })]),
    });
    await renderWithClerk(
      <MosaicProvider
        localization={{ overrides: { 'errors.verification_invalid_strategy': 'Ce portefeuille est indisponible.' } }}
      >
        <UserProfileWeb3WalletsSection />
      </MosaicProvider>,
    );
    const creation = holdRequests('post', '/v1/me/web3_wallets');
    await click(query.button('Connect MetaMask'));
    await waitFor(() => expect(creation.requests).toHaveLength(1));
    creation.fail('verification_invalid_strategy', 'Server copy');

    await waitFor(() => expect(query.alert()).toHaveTextContent('Ce portefeuille est indisponible.'));
    expect(query.text.maybe('Server copy')).toBeNull();
  });

  it.each(['switch', 'sign out'] as const)(
    'aborts wallet creation after %s during the provider prompt',
    async change => {
      const accountRequest = Promise.withResolvers<string[]>();
      const request = vi.fn(() => accountRequest.promise);
      vi.stubGlobal('ethereum', { request });
      serveFapi({
        environment: web3Environment(walletFactors),
        client: fapiClient([
          fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) }),
          fapiSession({ id: 'sess_2', user: fapiUser({ id: 'user_2' }) }),
        ]),
      });
      const { clerk } = await renderWithClerk(<UserProfileWeb3WalletsSection />);
      const original = clerk.user;
      if (!original) {
        throw new Error('Expected signed-in user');
      }
      const create = vi.spyOn(original, 'createWeb3Wallet');
      await click(query.button('Connect MetaMask'));
      await waitFor(() => expect(request).toHaveBeenCalledOnce());
      await act(() => (change === 'switch' ? clerk.setActive({ session: 'sess_2' }) : clerk.signOut()));
      expect(clerk.user?.id).toBe(change === 'switch' ? 'user_2' : undefined);
      if (change === 'switch') {
        expect.soft(query.button('Connect MetaMask')).toBeEnabled();
      }

      await act(async () => {
        accountRequest.resolve(['0x1234567890abcdef']);
        await accountRequest.promise;
      });

      expect(create).not.toHaveBeenCalled();
      if (change === 'switch') {
        expect(query.button('Connect MetaMask')).toBeEnabled();
        expect(query.alert.maybe()).toBeNull();
      }
    },
  );

  it('rechecks creation policy after the wallet provider prompt', async () => {
    const accountRequest = Promise.withResolvers<string[]>();
    vi.stubGlobal('ethereum', { request: vi.fn(() => accountRequest.promise) });
    const environment = web3Environment(walletFactors);
    const fapi = serveFapi({
      environment: fapiEnvironment({
        user_settings: {
          ...environment.user_settings,
          enterprise_sso: { enabled: true, self_serve_sso: false, self_serve_directory_sync: false },
        },
      }),
      client: fapiClient([
        fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) }),
        fapiSession({
          id: 'sess_2',
          user: fapiUser({ id: 'user_1', enterprise_accounts: [fapiEnterpriseAccount({ id: 'sso_1' })] }),
        }),
      ]),
    });
    const { clerk } = await renderWithClerk(<UserProfileWeb3WalletsSection />);
    const initialUser = clerk.user;
    if (!initialUser) {
      throw new Error('Expected signed-in user');
    }
    const create = vi.spyOn(initialUser, 'createWeb3Wallet');
    await click(query.button('Connect MetaMask'));
    await act(() => clerk.setActive({ session: 'sess_2' }));
    await act(async () => {
      accountRequest.resolve(['0x1234567890abcdef']);
      await accountRequest.promise;
    });

    expect(create).not.toHaveBeenCalled();
    expect(fapi.client.sessions[1]?.user.web3_wallets).toHaveLength(0);
    expect(query.button.maybe('Connect MetaMask')).toBeNull();
  });

  it('clears the previous user’s provider error and open wallet picker on session change', async () => {
    vi.stubGlobal('ethereum', { request: vi.fn(() => Promise.reject(new Error('First user wallet failure'))) });
    serveFapi({
      environment: web3Environment(walletFactors),
      client: fapiClient([
        fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) }),
        fapiSession({ id: 'sess_2', user: fapiUser({ id: 'user_2' }) }),
      ]),
    });
    const { clerk } = await renderWithClerk(<UserProfileWeb3WalletsSection />);
    await click(query.button('Connect MetaMask'));
    expect(await query.alert.wait()).toBeInTheDocument();
    await click(query.button('Connect Solana'));
    await waitFor(() => expect(query.dialog()).toBeVisible());

    await act(() => clerk.setActive({ session: 'sess_2' }));

    expect(query.dialog.maybe()).toBeNull();
    expect(query.alert.maybe()).toBeNull();
    expect(query.button('Connect MetaMask')).toBeEnabled();
  });

  it('holds one provider pending and allows a manual retry after an API error', async () => {
    vi.stubGlobal('ethereum', {
      request: vi.fn(({ method }: { method: string }) =>
        Promise.resolve(method === 'personal_sign' ? 'signature' : ['0x1234567890abcdef']),
      ),
    });
    const fapi = await renderWeb3();
    const hold = holdRequests('post', '/v1/me/web3_wallets');

    const metamaskButton = await query.button.wait('Connect MetaMask');
    act(() => {
      metamaskButton.click();
      query.button('Connect Solana').click();
    });
    expect(query.dialog.maybe()).toBeNull();
    await waitFor(() => expect(hold.requests).toHaveLength(1));
    expect(query.button('Connect MetaMask')).toHaveAttribute('aria-busy', 'true');
    expect(query.button('Connect Solana')).toBeDisabled();

    hold.fail('wallet_creation_failed');
    await waitFor(() => expect(query.alert()).toHaveTextContent('wallet_creation_failed'));
    expect(query.button('Connect MetaMask')).toBeEnabled();
    const retryFapi = serveFapi(fapi);
    await click(query.button('Connect MetaMask'));
    await waitFor(() =>
      expect(retryFapi.client.sessions[0]?.user.web3_wallets[0]?.verification?.status).toBe('verified'),
    );
    expect(await query.button.wait('Manage MetaMask')).toBeInTheDocument();
    expect(query.alert.maybe()).toBeNull();
  });

  it('clears a provider failure when a wallet action starts', async () => {
    vi.stubGlobal('ethereum', {
      request: vi.fn(() => Promise.resolve(['0x1234567890abcdef'])),
    });
    await renderWeb3({
      web3_wallets: [
        fapiWeb3Wallet({
          id: 'solana_wallet',
          web3_wallet: 'SolanaAddress123',
          verification: fapiVerification('web3_solana_signature', { status: 'verified' }),
        }),
      ],
    });
    const creation = holdRequests('post', '/v1/me/web3_wallets');

    await click(query.button('Connect MetaMask'));
    await waitFor(() => expect(creation.requests).toHaveLength(1));
    creation.fail('wallet_creation_failed');
    await waitFor(() => expect(query.alert()).toHaveTextContent('wallet_creation_failed'));

    const primary = holdRequests('post', '/v1/me');
    await click(query.button('Manage Solana'));
    await click(query.menuitem('Set as primary'));
    await waitFor(() => expect(primary.requests).toHaveLength(1));
    try {
      expect(query.alert.maybe()).toBeNull();
    } finally {
      primary.release();
    }
    await waitFor(() => expect(query.text('Primary')).toBeInTheDocument());
  });

  it('holds the wallet menu while setting primary and updates the badge in place', async () => {
    const fapi = await renderWeb3({
      web3_wallets: [
        fapiWeb3Wallet({ id: 'wallet_1', web3_wallet: '0x1234567890abcdef' }),
        fapiWeb3Wallet({ id: 'wallet_2', web3_wallet: '0xabcdef1234567890' }),
      ],
      primary_web3_wallet_id: 'wallet_1',
    });

    await waitFor(() => expect(query.button.all('Manage MetaMask')).toHaveLength(2));
    expect(query.button.all('Manage MetaMask')[1].closest('.cl-section-row')).toContainElement(
      screen.getByTitle('0xabcdef1234567890'),
    );
    await click(query.button.all('Manage MetaMask')[0]);
    expect(query.menuitem.maybe('Set as primary')).toBeNull();
    await press.Escape();
    await click(query.button.all('Manage MetaMask')[1]);
    const primary = holdRequests('post', '/v1/me');
    try {
      await click(query.menuitem('Set as primary'));
      await waitFor(() => expect(primary.requests).toHaveLength(1));
      const menu = query.menu();
      const item = within(menu).getByRole('menuitem', { name: 'Set as primary' });
      expect(item).toHaveAttribute('aria-busy', 'true');
      expect(within(menu).getByRole('menuitem', { name: 'Remove wallet' })).toHaveAttribute('aria-disabled', 'true');
      expect(await within(item).findByRole('progressbar', { name: 'Set as primary' })).toBeVisible();
      expect(query.button('Connect Solana')).toBeDisabled();
    } finally {
      primary.release();
    }

    await waitFor(() => expect(fapi.client.sessions[0]?.user.primary_web3_wallet_id).toBe('wallet_2'));
    await waitFor(() => expect(query.menu.maybe()).toBeNull());
    expect(query.button.all('Manage MetaMask')[1].closest('.cl-section-row')).toContainElement(
      screen.getByTitle('0xabcdef1234567890'),
    );
    const selectedRow = screen.getByTitle('0xabcdef1234567890').closest<HTMLElement>('.cl-section-row');
    expect(selectedRow).not.toBeNull();
    if (selectedRow) {
      expect(await within(selectedRow).findByText('Primary')).toBeInTheDocument();
    }
  });

  it('shows a primary update failure on the row and allows another attempt', async () => {
    const fapi = await renderWeb3({
      web3_wallets: [fapiWeb3Wallet({ id: 'wallet_1', web3_wallet: '0x1234567890abcdef' })],
    });
    const hold = holdRequests('post', '/v1/me');

    await click(await query.button.wait('Manage MetaMask'));
    await click(query.menuitem('Set as primary'));
    await waitFor(() => expect(hold.requests).toHaveLength(1));
    hold.fail('primary_update_failed');

    await waitFor(() => expect(query.alert()).toHaveTextContent('primary_update_failed'));
    expect(query.text.maybe('Cannot verify your account')).toBeNull();
    const retryFapi = serveFapi(fapi);
    await click(query.button('Manage MetaMask'));
    await click(query.menuitem('Set as primary'));
    await waitFor(() => expect(retryFapi.client.sessions[0]?.user.primary_web3_wallet_id).toBe('wallet_1'));
    expect(await query.text.wait('Primary')).toBeInTheDocument();
  });

  it('confirms removal and clears the primary after deleting the last wallet', async () => {
    const fapi = await renderWeb3({
      web3_wallets: [fapiWeb3Wallet({ id: 'wallet_1', web3_wallet: '0x1234567890abcdef' })],
      primary_web3_wallet_id: 'wallet_1',
    });

    await click(await query.button.wait('Manage MetaMask'));
    await click(query.menuitem('Remove wallet'));
    expect(query.alertdialog()).toHaveTextContent('0x1234...cdef');
    await click(within(query.alertdialog()).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(fapi.client.sessions[0]?.user.web3_wallets).toHaveLength(0));
    expect(fapi.client.sessions[0]?.user.primary_web3_wallet_id).toBeNull();
  });

  it('keeps a failed wallet removal in its confirmation for a manual retry', async () => {
    const fapi = await renderWeb3({
      web3_wallets: [fapiWeb3Wallet({ id: 'wallet_1', web3_wallet: '0x1234567890abcdef' })],
    });
    const hold = holdRequests('post', '/v1/me/web3_wallets/:id');

    await click(await query.button.wait('Manage MetaMask'));
    await click(query.menuitem('Remove wallet'));
    const confirm = within(query.alertdialog()).getByRole('button', { name: 'Remove' });
    await click(confirm);
    await waitFor(() => expect(hold.requests).toHaveLength(1));
    expect(confirm).toHaveAttribute('aria-busy', 'true');
    const manage = query.button.hidden('Manage MetaMask');
    expect(manage).toHaveAttribute('aria-disabled', 'true');
    hold.fail('wallet_removal_failed');

    await waitFor(() =>
      expect(within(query.alertdialog()).getByRole('alert')).toHaveTextContent('wallet_removal_failed'),
    );
    await waitFor(() => expect(confirm).not.toHaveAttribute('aria-busy', 'true'));
    expect(manage).not.toHaveAttribute('aria-disabled', 'true');
    const retryFapi = serveFapi(fapi);
    await click(confirm);
    await waitFor(() => expect(retryFapi.client.sessions[0]?.user.web3_wallets).toHaveLength(0));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
  });

  async function renderTwoWalletsNeedingReverification() {
    const fapi = await renderWeb3(
      {
        web3_wallets: [
          fapiWeb3Wallet({ id: 'wallet_1', web3_wallet: '0x1234567890abcdef' }),
          fapiWeb3Wallet({ id: 'wallet_2', web3_wallet: '0xabcdef1234567890' }),
        ],
        primary_web3_wallet_id: 'wallet_1',
      },
      { verification: { secrets: { password: 'hunter2' } } },
    );
    demandReverificationOnce('/v1/me');
    await waitFor(() => expect(query.button.all('Manage MetaMask')).toHaveLength(2));
    return fapi;
  }

  const secondManage = () => {
    const row = screen.getByTitle('0xabcdef1234567890').closest<HTMLElement>('.cl-section-row');
    if (!row) {
      throw new Error('The second wallet row is missing.');
    }
    return within(row).getByRole('button', { name: 'Manage MetaMask' });
  };

  it('verifies the session before setting a wallet as primary and returns focus to its menu', async () => {
    const fapi = await renderTwoWalletsNeedingReverification();

    await click(secondManage());
    await click(query.menuitem('Set as primary'));
    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
    await waitFor(() => expect(query.menu.maybe.hidden()).toBeNull());
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();

    await waitFor(() => expect(fapi.client.sessions[0]?.user.primary_web3_wallet_id).toBe('wallet_2'));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await waitFor(() => expect(secondManage()).toHaveFocus());
  });

  it('lets the user cancel wallet verification quietly and retry the primary action', async () => {
    const fapi = await renderTwoWalletsNeedingReverification();

    await click(secondManage());
    await click(query.menuitem('Set as primary'));
    await query.text.wait('Enter your current password to continue');
    await click(within(query.dialog()).getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.primary_web3_wallet_id).toBe('wallet_1');
    expect(query.alert.maybe()).toBeNull();
    await waitFor(() => expect(secondManage()).toHaveFocus());

    await waitFor(() => expect(query.menu.maybe()).toBeNull());
    await click(secondManage());
    await click(query.menuitem('Set as primary'));
    await waitFor(() => expect(fapi.client.sessions[0]?.user.primary_web3_wallet_id).toBe('wallet_2'));
  });

  it('keeps the wallet verification dialog open while retrying and reports an ordinary retry error', async () => {
    const fapi = await renderTwoWalletsNeedingReverification();

    await click(secondManage());
    await click(query.menuitem('Set as primary'));
    await query.text.wait('Enter your current password to continue');
    const dialog = query.dialog();
    const replay = holdRequests('post', '/v1/me');
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();
    await waitFor(() => expect(replay.requests).toHaveLength(1));

    expect(within(dialog).queryByRole('button', { name: 'Close' })).toBeNull();
    await press.Escape();
    expect(dialog).toBeVisible();
    expect(fapi.client.sessions[0]?.user.primary_web3_wallet_id).toBe('wallet_1');

    replay.fail('primary_update_failed');
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await waitFor(() => expect(query.alert()).toHaveTextContent('primary_update_failed'));
  });

  it('waits for a verification factor before opening the wallet dialog', async () => {
    await renderTwoWalletsNeedingReverification();
    const start = holdRequests('post', '/v1/client/sessions/:id/verify');

    await click(secondManage());
    await click(query.menuitem('Set as primary'));
    await waitFor(() => expect(start.requests).toHaveLength(1));
    expect(query.dialog.maybe()).toBeNull();

    start.release();
    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
  });

  async function renderMetaMaskNeedingReverification() {
    vi.stubGlobal('ethereum', {
      request: vi.fn(({ method }: { method: string }) =>
        Promise.resolve(method === 'personal_sign' ? 'signature' : ['0x1234567890abcdef']),
      ),
    });
    const fapi = await renderWeb3({}, { verification: { secrets: { password: 'hunter2' } } });
    demandReverificationOnce('/v1/me/web3_wallets');
    return fapi;
  }

  it('verifies the session before connecting a wallet, then verifies the wallet', async () => {
    const fapi = await renderMetaMaskNeedingReverification();

    await click(await query.button.wait('Connect MetaMask'));
    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();

    await waitFor(() => expect(fapi.client.sessions[0]?.user.web3_wallets[0]?.verification?.status).toBe('verified'));
    expect(fapi.client.sessions[0]?.user.web3_wallets).toHaveLength(1);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(await query.button.wait('Manage MetaMask')).toBeInTheDocument();
  });

  it('lets the user cancel connection verification quietly and connect again', async () => {
    const fapi = await renderMetaMaskNeedingReverification();

    await click(await query.button.wait('Connect MetaMask'));
    await query.text.wait('Enter your current password to continue');
    await click(within(query.dialog()).getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.web3_wallets).toHaveLength(0);
    expect(query.alert.maybe()).toBeNull();
    await waitFor(() => expect(query.button('Connect MetaMask')).toHaveFocus());
    expect(query.button('Connect MetaMask')).toBeEnabled();

    await click(query.button('Connect MetaMask'));
    await waitFor(() => expect(fapi.client.sessions[0]?.user.web3_wallets[0]?.verification?.status).toBe('verified'));
  });

  it('reports a wallet creation error after connection verification', async () => {
    await renderMetaMaskNeedingReverification();

    await click(await query.button.wait('Connect MetaMask'));
    await query.text.wait('Enter your current password to continue');
    const replay = holdRequests('post', '/v1/me/web3_wallets');
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();
    await waitFor(() => expect(replay.requests).toHaveLength(1));

    replay.fail('wallet_creation_failed');
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await waitFor(() => expect(query.alert()).toHaveTextContent('wallet_creation_failed'));
    expect(query.button('Connect MetaMask')).toBeEnabled();
  });

  it('verifies the session when removal demands it, then removes the wallet', async () => {
    const fapi = await renderWeb3(
      { web3_wallets: [fapiWeb3Wallet({ id: 'wallet_1', web3_wallet: '0x1234567890abcdef' })] },
      { verification: { secrets: { password: 'hunter2' } } },
    );
    demandReverificationOnce('/v1/me/web3_wallets/wallet_1');

    await click(await query.button.wait('Manage MetaMask'));
    await click(query.menuitem('Remove wallet'));
    await click(within(query.alertdialog()).getByRole('button', { name: 'Remove' }));

    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
    await type('hunter2\n', query.labeled('Password'));

    await waitFor(() => expect(fapi.client.sessions[0]?.user.web3_wallets).toHaveLength(0));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
  });

  it('cancels removal, then removes the newly selected wallet', async () => {
    const fapi = await renderWeb3({
      web3_wallets: [
        fapiWeb3Wallet({ id: 'wallet_1', web3_wallet: '0x1234567890abcdef' }),
        fapiWeb3Wallet({ id: 'wallet_2', web3_wallet: '0xabcdef1234567890' }),
      ],
      primary_web3_wallet_id: 'wallet_2',
    });
    const first = query.button.all('Manage MetaMask')[1];
    first.focus();
    await press.Enter();
    await click(await query.menuitem.wait('Remove wallet'));
    await press.Escape();
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.web3_wallets).toHaveLength(2);
    await click(query.button.all('Manage MetaMask')[0]);
    await click(query.menuitem('Remove wallet'));
    expect(query.alertdialog()).toHaveTextContent('0xabcd...7890');
    await click(query.button('Remove'));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.web3_wallets.map(wallet => wallet.id)).toEqual(['wallet_1']);
    expect(fapi.client.sessions[0]?.user.primary_web3_wallet_id).toBe('wallet_1');
    expect(query.text('Primary')).toBeInTheDocument();
  });

  it('distinguishes localized discovery loading and failure from no installed wallets', async () => {
    const props = { onConnect: vi.fn() };
    const localization = {
      messages: {
        userProfile: {
          web3Wallets: {
            solanaDialog: {
              loading: 'Recherche des portefeuilles…',
              loadError: 'Chargement impossible.',
            },
          },
        },
      },
    };
    const { rerender } = await render(
      <MosaicProvider localization={localization}>
        <Dialog.Root open>
          <Dialog.Popup variant='card'>
            <UserProfileSolanaWalletView
              {...props}
              discovery={{ status: 'loading' }}
            />
          </Dialog.Popup>
        </Dialog.Root>
      </MosaicProvider>,
    );

    expect(await query.status.wait()).toHaveTextContent('Recherche des portefeuilles…');
    expect(query.text.maybe('No Solana wallets are available.')).toBeNull();
    expect(query.link.maybe('Find a Solana wallet')).toBeNull();

    await rerender(
      <MosaicProvider localization={localization}>
        <Dialog.Root open>
          <Dialog.Popup variant='card'>
            <UserProfileSolanaWalletView
              {...props}
              discovery={{ status: 'error' }}
            />
          </Dialog.Popup>
        </Dialog.Root>
      </MosaicProvider>,
    );

    expect(query.alert()).toHaveTextContent('Chargement impossible.');
    expect(query.status.maybe()).toBeNull();
    expect(query.text.maybe('No Solana wallets are available.')).toBeNull();
    expect(query.link.maybe('Find a Solana wallet')).toBeNull();
    expect(query.button.maybe(/Retry|Try again/)).toBeNull();
    expect(props.onConnect).not.toHaveBeenCalled();
  });

  it('renders caller-supplied Solana wallets and forwards the chosen name', async () => {
    const props = { onConnect: vi.fn() };
    const { rerender } = await render(
      <MosaicProvider>
        <Dialog.Root open>
          <Dialog.Popup variant='card'>
            <UserProfileSolanaWalletView
              {...props}
              discovery={{ status: 'ready', wallets: [{ name: 'Supplied Solana', icon: '' }] }}
            />
          </Dialog.Popup>
        </Dialog.Root>
      </MosaicProvider>,
    );

    await click(await query.button.wait('Supplied Solana'));
    expect(props.onConnect).toHaveBeenCalledExactlyOnceWith('Supplied Solana');

    await rerender(
      <MosaicProvider>
        <Dialog.Root open>
          <Dialog.Popup variant='card'>
            <UserProfileSolanaWalletView
              {...props}
              discovery={{ status: 'ready', wallets: [] }}
            />
          </Dialog.Popup>
        </Dialog.Root>
      </MosaicProvider>,
    );
    expect(query.button.maybe('Supplied Solana')).toBeNull();
    expect(query.text('No Solana wallets are available.')).toBeInTheDocument();
  });

  it('shows only eligible Solana wallets and refreshes when wallets register or unregister', async () => {
    const wallet = {
      version: '1.0.0' as const,
      name: 'Eligible Solana',
      icon: 'data:image/svg+xml;base64,' as const,
      chains: ['solana:mainnet' as const],
      accounts: [],
      features: {
        'standard:connect': { version: '1.0.0' as const, connect: () => Promise.resolve({ accounts: [] }) },
        'solana:signMessage': { version: '1.0.0' as const, signMessage: () => Promise.resolve([]) },
      },
    };
    const registries: WindowAppReadyEventAPI[] = [];
    const unregister: Array<() => void> = [];
    const register = (api: WindowAppReadyEventAPI) => {
      registries.push(api);
      unregister.push(
        api.register(
          {
            ...wallet,
            name: 'Cannot connect',
            features: { 'solana:signMessage': wallet.features['solana:signMessage'] },
          },
          { ...wallet, name: 'Cannot sign', features: { 'standard:connect': wallet.features['standard:connect'] } },
          { ...wallet, name: 'Wrong chain', chains: ['ethereum:mainnet'] },
        ),
      );
    };
    const onAppReady = (event: Event & { detail?: WindowAppReadyEventAPI }) => {
      if (event.detail) {
        register(event.detail);
      }
    };
    window.addEventListener('wallet-standard:app-ready', onAppReady);
    window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: register }));
    let unregisterEligible: Array<() => void> = [];
    try {
      await renderWeb3();
      await click(query.button('Connect Solana'));
      expect(query.button.maybe('Cannot connect')).toBeNull();
      expect(query.button.maybe('Cannot sign')).toBeNull();
      expect(query.button.maybe('Wrong chain')).toBeNull();
      expect(query.text('No Solana wallets are available.')).toBeInTheDocument();

      act(() => {
        unregisterEligible = registries.map(api => api.register(wallet));
      });
      expect(await query.button.wait('Eligible Solana')).toBeEnabled();
      act(() => unregisterEligible.forEach(remove => remove()));
      await waitFor(() => expect(query.button.maybe('Eligible Solana')).toBeNull());
      expect(query.text('No Solana wallets are available.')).toBeInTheDocument();
    } finally {
      window.removeEventListener('wallet-standard:app-ready', onAppReady);
      unregister.forEach(remove => remove());
      unregisterEligible.forEach(remove => remove());
    }
  });

  it('connects the chosen Solana wallet and verifies it through Clerk', async () => {
    const account = {
      address: 'SolanaAddress123',
      publicKey: new Uint8Array([1, 2, 3]),
      chains: ['solana:mainnet' as const],
      features: ['solana:signMessage' as const],
    };
    const connect = vi.fn(() => Promise.resolve({ accounts: [account] }));
    const signMessage = vi.fn(() => Promise.resolve([{ signature: new Uint8Array([4, 5, 6]) }]));
    const wallet = {
      version: '1.0.0' as const,
      name: 'Test Solana',
      icon: 'data:image/svg+xml;base64,' as const,
      chains: ['solana:mainnet' as const],
      accounts: [account],
      features: {
        'standard:connect': { version: '1.0.0' as const, connect },
        'solana:signMessage': { version: '1.0.0' as const, signMessage },
      },
    };
    const secondAccount = { ...account, address: 'SecondSolanaAddress456' };
    const secondConnect = vi.fn(() => Promise.resolve({ accounts: [secondAccount] }));
    const secondSignMessage = vi.fn(() => Promise.resolve([{ signature: new Uint8Array([7, 8, 9]) }]));
    const secondWallet = {
      ...wallet,
      name: 'Second Solana',
      accounts: [secondAccount],
      features: {
        'standard:connect': { version: '1.0.0' as const, connect: secondConnect },
        'solana:signMessage': { version: '1.0.0' as const, signMessage: secondSignMessage },
      },
    };
    const unregister = registerWallets(wallet, secondWallet);
    try {
      const fapi = await renderWeb3();

      await click(await query.button.wait('Connect Solana'));
      await click(query.button('Close'));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      await click(query.button('Connect Solana'));
      await press.Escape();
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      await click(query.button('Connect Solana'));
      const creation = holdRequests('post', '/v1/me/web3_wallets');
      await click(query.button('Second Solana'));
      act(() => {
        query.button('Second Solana').click();
      });
      await waitFor(() => expect(creation.requests).toHaveLength(1));
      expect(query.button('Second Solana')).toHaveAttribute('aria-busy', 'true');
      expect(query.button('Second Solana')).toHaveFocus();
      expect(query.button('Test Solana')).toBeDisabled();
      await press.Escape();
      expect(query.dialog()).toBeVisible();
      creation.fail('wallet_creation_failed');
      await waitFor(() =>
        expect(within(query.dialog()).getByRole('alert')).toHaveTextContent('wallet_creation_failed'),
      );
      expect(query.alert.all.hidden()).toHaveLength(1);
      const retryFapi = serveFapi(fapi);
      await click(query.button('Second Solana'));
      await waitFor(() =>
        expect(retryFapi.client.sessions[0]?.user.web3_wallets[0]?.verification?.status).toBe('verified'),
      );
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      expect(retryFapi.client.sessions[0]?.user.web3_wallets[0]?.web3_wallet).toBe('SecondSolanaAddress456');
      expect(connect).not.toHaveBeenCalled();
      expect(signMessage).not.toHaveBeenCalled();
      expect(secondConnect).toHaveBeenCalledTimes(2);
      expect(secondSignMessage).toHaveBeenCalledOnce();
      expect(await query.button.wait('Manage Solana')).toBeInTheDocument();
    } finally {
      unregister();
    }
  });

  it.each(['Cancel', 'Close', 'Escape'] as const)(
    'clears the previous Solana failure when reopened after %s',
    async dismissal => {
      const connect = vi.fn(() => Promise.reject(new Error('Wallet rejected connection')));
      const wallet = {
        version: '1.0.0' as const,
        name: 'Test Solana',
        icon: 'data:image/svg+xml;base64,' as const,
        chains: ['solana:mainnet' as const],
        accounts: [],
        features: {
          'standard:connect': { version: '1.0.0' as const, connect },
          'solana:signMessage': {
            version: '1.0.0' as const,
            signMessage: () => Promise.resolve([{ signature: new Uint8Array([4, 5, 6]) }]),
          },
        },
      };
      const unregister = registerWallets(wallet);
      try {
        await renderWeb3();
        await click(query.button('Connect Solana'));
        await click(await query.button.wait('Test Solana'));
        await waitFor(() =>
          expect(within(query.dialog()).getByRole('alert')).toHaveTextContent(
            'Something went wrong. Please try again.',
          ),
        );

        if (dismissal === 'Escape') {
          await press.Escape();
        } else {
          await click(within(query.dialog()).getByRole('button', { name: dismissal }));
        }
        await waitFor(() => expect(query.dialog.maybe()).toBeNull());
        expect(query.alert()).toHaveTextContent('Something went wrong. Please try again.');
        await click(query.button('Connect Solana'));

        expect(within(query.dialog()).queryByText('Something went wrong. Please try again.')).toBeNull();
        expect(query.button('Test Solana')).toBeEnabled();
        await click(query.button('Test Solana'));
        await waitFor(() =>
          expect(within(query.dialog()).getByRole('alert')).toHaveTextContent(
            'Something went wrong. Please try again.',
          ),
        );
        expect(connect).toHaveBeenCalledTimes(2);
      } finally {
        unregister();
      }
    },
  );

  it('lists the Solana wallets installed when the picker is reopened', async () => {
    const solanaWallet = (name: string) => ({
      version: '1.0.0' as const,
      name,
      icon: 'data:image/svg+xml;base64,' as const,
      chains: ['solana:mainnet' as const],
      accounts: [],
      features: {
        'standard:connect': { version: '1.0.0' as const, connect: () => Promise.resolve({ accounts: [] }) },
        'solana:signMessage': { version: '1.0.0' as const, signMessage: () => Promise.resolve([]) },
      },
    });
    const unregisterPhantom = registerWallets(solanaWallet('Phantom'));
    let unregisterBackpack = () => {};
    try {
      await renderWeb3();

      await click(await query.button.wait('Connect Solana'));
      expect(await query.button.wait('Phantom')).toBeVisible();
      await click(query.button('Cancel'));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());

      unregisterPhantom();
      unregisterBackpack = registerWallets(solanaWallet('Backpack'));
      await click(query.button('Connect Solana'));

      expect(await query.button.wait('Backpack')).toBeVisible();
      expect(query.button.maybe('Phantom')).toBeNull();
    } finally {
      unregisterPhantom();
      unregisterBackpack();
    }
  });

  // TODO: Share Solana discovery and filtering only after verifying parity with the legacy UI.
  // TODO: Share identification sorting only after verifying parity for legacy email, phone, and wallet sections.
  // TODO: Add recovery for abandoned MetaMask connections. In Brave, closing the locked wallet prompt
  // left wallet_requestPermissions pending. Refresh cleared Clerk's error, but a new connection returned -32002.
  // Clerk cancellation must release the UI and ignore late responses without claiming to cancel the wallet request.
  // The injected MetaMask API exposes no supported method to cancel that request, and clerk_go cannot clear it.
});
