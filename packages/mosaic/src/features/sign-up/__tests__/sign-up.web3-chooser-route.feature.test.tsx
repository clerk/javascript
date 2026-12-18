import { screen, waitFor } from '@testing-library/react';
import { expect, it, onTestFinished } from 'vitest';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { holdWalletRegistry, registerWallets, solanaWallet } from '../../../__tests__/feature/wallets';
import { click, query } from '../../../__tests__/testing';
import { MosaicProvider } from '../../../mosaic-provider';
import { SignUp } from '../sign-up';
import {
  continueButton,
  lateHostRouter,
  RouteProbe,
  visitWithQuery,
  watchFor,
  web3Environment,
} from './sign-up.fixtures';

it('shows the chooser with its spinner, then the wallets, when the chooser route opens without the button', async () => {
  onTestFinished(registerWallets(solanaWallet('Phantom')));
  const registry = holdWalletRegistry();
  serveFapi({ environment: web3Environment(['web3_solana_signature']) });
  await renderWithClerk(
    <>
      <SignUp />
      <RouteProbe />
    </>,
  );
  await query.button.wait(/Solana/);

  await click(query.button('Open the wallet chooser route'));

  expect(await query.heading.wait('Sign up with Solana')).toBeInTheDocument();
  expect(await query.progressbar.wait('Loading…')).toBeInTheDocument();

  registry.release();

  expect(await query.button.wait(/Phantom/)).toBeInTheDocument();
  expect(query.progressbar.maybe('Loading…')).toBeNull();
});

it('keeps the Solana button pending, and not Continue, until a late host router shows the chooser', async () => {
  onTestFinished(registerWallets(solanaWallet('Phantom')));
  visitWithQuery('/sign-up');
  const host = lateHostRouter();
  serveFapi({
    environment: web3Environment(['web3_solana_signature'], {
      attributes: { email_address: { required: true }, password: { required: true } },
    }),
  });
  await renderWithClerk(
    <MosaicProvider routing={{ adapter: host.adapter }}>
      <SignUp
        routing='path'
        path='/sign-up'
      />
    </MosaicProvider>,
  );
  const solana = await screen.findByRole('button', { name: /Solana/ });
  const continues = continueButton();
  const sawContinuePending = watchFor(() => continues.getAttribute('aria-busy') === 'true');
  const sawSolanaIdle = watchFor(
    () => window.location.pathname === '/sign-up/choose-wallet' && solana.getAttribute('aria-busy') !== 'true',
  );

  await click(solana);
  await waitFor(() => expect(window.location.pathname).toBe('/sign-up/choose-wallet'));
  await waitFor(() => expect(solana).toHaveAttribute('aria-busy', 'true'));
  expect([sawContinuePending(), sawSolanaIdle()]).toEqual([false, false]);

  await host.catchUp();

  expect(await screen.findByRole('heading', { name: 'Sign up with Solana' })).toBeInTheDocument();
});
