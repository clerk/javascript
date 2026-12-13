import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { onTestFinished } from 'vitest';

import { type FakeFapiSeed, serveFapi } from '../../../__tests__/feature/fake-fapi';
import { fapiEmailAddress, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignIn, type SignInProps } from '../sign-in';

export const EMAIL = 'ada@example.com';
export const PASSWORD = 'correct-horse-battery';
export const ACTIVATION = '/v1/client/sessions/:id/touch';

export const sessionOf = (id: string, emailAddress: string) =>
  fapiSession({
    id,
    user: fapiUser({
      id: `user_${id}`,
      email_addresses: [fapiEmailAddress({ id: `idn_${id}`, email_address: emailAddress })],
    }),
  });

export async function renderSignIn(
  seed: FakeFapiSeed = {},
  props: SignInProps = {},
  options?: NonNullable<Parameters<typeof renderWithClerk>[1]>['loadOptions'],
) {
  const fapi = serveFapi({ signIn: { users: { [EMAIL]: { password: PASSWORD } } }, ...seed });
  const view = await renderWithClerk(<SignIn {...props} />, { loadOptions: options });
  return { ...view, fapi, user: userEvent.setup() };
}

export function visit(url: string) {
  const original = window.location.href;
  window.history.replaceState(null, '', url);
  onTestFinished(() => window.history.replaceState(null, '', original));
}

export const startHeading = () => screen.findByRole('heading', { name: 'Sign in to Acme' });
export const passwordHeading = () => screen.findByRole('heading', { name: 'Enter your password' });
export const passwordField = () => screen.getByLabelText('Password', { selector: 'input' });
export const continueButton = () => screen.getByRole('button', { name: 'Continue' });

export async function submitIdentifier(
  user: ReturnType<typeof userEvent.setup>,
  identifier = EMAIL,
  label = 'Email address',
) {
  await user.type(await screen.findByRole('textbox', { name: label }), identifier);
  await user.click(continueButton());
}

export async function submitPassword(user: ReturnType<typeof userEvent.setup>, password = PASSWORD) {
  await user.type(passwordField(), password);
  await user.click(continueButton());
}
