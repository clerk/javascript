import { expect, it, onTestFinished } from 'vitest';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { holdWalletRegistry, registerWallets, solanaWallet } from '../../../__tests__/feature/wallets';
import { click, query } from '../../../__tests__/testing';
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
  await query.button.wait(/Solana/);

  await click(query.button('Open the wallet chooser route'));

  expect(await query.heading.wait('Sign up with Solana')).toBeInTheDocument();
  expect(await query.progressbar.wait('Loading…')).toBeInTheDocument();

  registry.release();

  expect(await query.button.wait(/Phantom/)).toBeInTheDocument();
  expect(query.progressbar.maybe('Loading…')).toBeNull();
});
