import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { holdWalletRegistry } from '../../../__tests__/feature/wallets';
import { SignUp } from '../sign-up';
import { web3Environment } from './sign-up.fixtures';

it('stays on the start screen with the generic error and a usable button when the wallets cannot load', async () => {
  const registry = holdWalletRegistry();
  serveFapi({ environment: web3Environment(['web3_metamask_signature', 'web3_solana_signature']) });
  await renderWithClerk(<SignUp />);
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: /Solana/ }));
  await waitFor(() => expect(registry.requests).toHaveLength(1));
  registry.fail();

  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong. Please try again.'));
  expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Sign up with Solana' })).toBeNull();
  expect(screen.getByRole('button', { name: /Solana/ })).not.toHaveAttribute('aria-busy');
  expect(screen.getByRole('button', { name: /Solana/ })).toBeEnabled();
  expect(screen.getByRole('button', { name: /MetaMask/ })).toBeEnabled();
});
