import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, onTestFinished, vi } from 'vitest';

import { serveFapi } from '../../../__tests__/feature/fake-fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignUp } from '../sign-up';
import { web3Environment } from './sign-up.fixtures';

it('waits for the Solana chooser to open before asking installed wallets to register', async () => {
  const appReady: Event[] = [];
  const onAppReady = (event: Event) => appReady.push(event);
  window.addEventListener('wallet-standard:app-ready', onAppReady);
  onTestFinished(() => window.removeEventListener('wallet-standard:app-ready', onAppReady));
  serveFapi({ environment: web3Environment(['web3_solana_signature']) });
  await renderWithClerk(<SignUp />);
  const user = userEvent.setup();

  await screen.findByRole('button', { name: /Solana/ });
  await vi.dynamicImportSettled();
  expect(appReady).toHaveLength(0);

  await user.click(screen.getByRole('button', { name: /Solana/ }));

  expect(await screen.findByRole('heading', { name: 'Sign up with Solana' })).toBeInTheDocument();
  await waitFor(() => expect(appReady).toHaveLength(1));
});
