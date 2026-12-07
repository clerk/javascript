import { waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { holdWalletRegistry } from '../../../__tests__/feature/wallets';
import { click, query } from '../../../__tests__/testing';
import { SignUp } from '../sign-up';
import { web3Environment } from './sign-up.fixtures';

it('stays on the start screen with the generic error and a usable button when the wallets cannot load', async () => {
  const registry = holdWalletRegistry();
  serveFapi({ environment: web3Environment(['web3_metamask_signature', 'web3_solana_signature']) });
  await renderWithClerk(<SignUp />);

  await click(await query.button.wait(/Solana/));
  await waitFor(() => expect(registry.requests).toHaveLength(1));
  registry.fail();

  await waitFor(() => expect(query.alert()).toHaveTextContent('Something went wrong. Please try again.'));
  expect(query.heading('Create your account')).toBeInTheDocument();
  expect(query.heading.maybe('Sign up with Solana')).toBeNull();
  expect(query.button(/Solana/)).not.toHaveAttribute('aria-busy');
  expect(query.button(/Solana/)).toBeEnabled();
  expect(query.button(/MetaMask/)).toBeEnabled();
});
