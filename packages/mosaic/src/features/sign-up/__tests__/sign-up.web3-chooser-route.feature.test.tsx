import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, onTestFinished } from 'vitest';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { holdWalletRegistry, registerWallets, solanaWallet } from '../../../__tests__/feature/wallets';
import { SignUp } from '../sign-up';
import { RouteProbe, web3Environment } from './sign-up.fixtures';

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
  const user = userEvent.setup();
  await screen.findByRole('button', { name: /Solana/ });

  await user.click(screen.getByRole('button', { name: 'Open the wallet chooser route' }));

  expect(await screen.findByRole('heading', { name: 'Sign up with Solana' })).toBeInTheDocument();
  expect(await screen.findByRole('progressbar', { name: 'Loading…' })).toBeInTheDocument();

  registry.release();

  expect(await screen.findByRole('button', { name: /Phantom/ })).toBeInTheDocument();
  expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
});
