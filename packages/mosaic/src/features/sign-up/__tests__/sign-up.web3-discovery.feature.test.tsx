import { waitFor } from '@testing-library/react';
import { expect, it, onTestFinished, vi } from 'vitest';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { holdWalletRegistry, registerWallets, solanaWallet } from '../../../__tests__/feature/wallets';
import { click, query } from '../../../__tests__/testing';
import { SignUp } from '../sign-up';
import { continueButton, watchFor, web3Environment } from './sign-up.fixtures';

it('keeps the start screen busy on the Solana button until the wallets load, then opens the chooser with them listed', async () => {
  const appReady: Event[] = [];
  const onAppReady = (event: Event) => appReady.push(event);
  window.addEventListener('wallet-standard:app-ready', onAppReady);
  onTestFinished(() => window.removeEventListener('wallet-standard:app-ready', onAppReady));
  onTestFinished(registerWallets(solanaWallet('Phantom')));
  const registry = holdWalletRegistry();
  serveFapi({
    environment: web3Environment(['web3_metamask_signature', 'web3_solana_signature'], {
      attributes: { email_address: { required: true }, password: { required: true }, web3_wallet: { required: false } },
    }),
  });
  await renderWithClerk(<SignUp />);

  await query.button.wait(/Solana/);
  await vi.dynamicImportSettled();
  expect(appReady).toHaveLength(0);
  const chooserSpinner = watchFor(() => query.progressbar.maybe('Loading…') !== null);

  await click(query.button(/Solana/));

  await waitFor(() => expect(registry.requests).toHaveLength(1));
  expect(query.heading('Create your account')).toBeInTheDocument();
  expect(query.button(/Solana/)).toHaveAttribute('aria-busy', 'true');
  expect(query.button(/MetaMask/)).toBeDisabled();
  expect(continueButton()).toHaveAttribute('aria-disabled', 'true');
  expect(query.heading.maybe('Sign up with Solana')).toBeNull();

  registry.release();

  expect(await query.heading.wait('Sign up with Solana')).toBeInTheDocument();
  expect(query.button(/Phantom/)).toBeInTheDocument();
  expect(chooserSpinner()).toBe(false);
  expect(appReady).toHaveLength(1);
});
