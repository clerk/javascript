import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { onTestFinished } from 'vitest';

import { type FakeFapiSeed, serveFapi } from '../../../__tests__/feature/fake-fapi';
import { VERIFICATION_CODE } from '../../../__tests__/feature/fake-fapi/shared';
import { fapiEmailAddress, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignIn, type SignInProps } from '../sign-in';

export const EMAIL = 'ada@example.com';
export const PASSWORD = 'correct-horse-battery';
export const ACTIVATION = '/v1/client/sessions/:id/touch';
export const CODE_SEND = '/v1/client/sign_ins/:id/prepare_first_factor';
export const CODE_ATTEMPT = '/v1/client/sign_ins/:id/attempt_first_factor';
export const SECOND_FACTOR_SEND = '/v1/client/sign_ins/:id/prepare_second_factor';
export const SECOND_FACTOR_ATTEMPT = '/v1/client/sign_ins/:id/attempt_second_factor';
/** A user with no password, who signs in with a code sent to their email, as on an instance with email codes. */
export const EMAIL_CODE_USERS = { [EMAIL]: { firstFactors: ['email_code'] as const } };
export const NEW_DEVICE_NOTICE =
  'You’re signing in from a new device. We’re asking for verification to keep your account secure.';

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
  options?: Parameters<typeof renderWithClerk>[1],
) {
  const fapi = serveFapi({ signIn: { users: { [EMAIL]: { password: PASSWORD } } }, ...seed });
  const view = await renderWithClerk(<SignIn {...props} />, options);
  return { ...view, fapi, user: userEvent.setup() };
}

export function visit(url: string) {
  const original = window.location.href;
  window.history.replaceState(null, '', url);
  onTestFinished(() => window.history.replaceState(null, '', original));
}

/**
 * The step a heading belongs to, the one the user sees. A step the flow leaves stays mounted, hidden and inert,
 * until its exit transition ends, so a query of the whole screen can still find the leaving step's text.
 */
export function activeStep(heading: HTMLElement): HTMLElement {
  const step = heading.closest<HTMLElement>('[data-step]');
  if (!step || step.closest('[aria-hidden="true"]')) {
    throw new Error(`"${heading.textContent}" is not in the active step`);
  }
  return step;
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

export const totpHeading = () => screen.findByRole('heading', { name: 'Two-step verification' });
export const phoneCodeHeading = () => screen.findByRole('heading', { name: 'Check your phone' });
export const backupCodeHeading = () => screen.findByRole('heading', { name: 'Enter a backup code' });
export const emailCodeHeading = () => screen.findByRole('heading', { name: 'Check your email' });
export const methodsHeading = () => screen.findByRole('heading', { name: 'Use another method' });
export const helpHeading = () => screen.findByRole('heading', { name: 'Get help' });
export const codeField = () => screen.getByRole('textbox', { name: 'Verification code' });
/** Resolves once the code is out, when Resend shows its countdown. */
export const codeSent = () => screen.findByRole('button', { name: /^Resend \(\d+\)$/ });

export async function enterCode(user: ReturnType<typeof userEvent.setup>, code = VERIFICATION_CODE) {
  await codeSent();
  await user.click(codeField());
  await user.keyboard(code);
}

/** Types a second-factor code. An authenticator app's card has no send to wait for. */
export async function enterSecondFactorCode(user: ReturnType<typeof userEvent.setup>, code = VERIFICATION_CODE) {
  await user.click(codeField());
  await user.keyboard(code);
}
