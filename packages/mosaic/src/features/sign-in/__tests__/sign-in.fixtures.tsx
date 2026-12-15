import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { onTestFinished, vi } from 'vitest';

import { type FakeFapiSeed, serveFapi } from '../../../__tests__/feature/fake-fapi';
import { VERIFICATION_CODE } from '../../../__tests__/feature/fake-fapi/shared';
import type { FakeSignInFirstFactor } from '../../../__tests__/feature/fake-fapi/sign-in';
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
/** The screen a heading is on. The screen it replaced can show the same text while it slides out. */
export function screenOf(heading: HTMLElement) {
  const step = heading.closest<HTMLElement>('[data-step]');
  if (!step) {
    throw new Error('The heading is not on a flow screen.');
  }
  return within(step);
}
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

/** A password user whose sign-in lists a reset code by email and an email code. */
export const RESET_BY_EMAIL: readonly FakeSignInFirstFactor[] = ['password', 'reset_password_email_code', 'email_code'];
export const RESET_PASSWORD = 'new-horse-battery';
export const RESET_SUCCESS = 'Your password was successfully changed. Signing you in, please wait a moment.';
/** How long `ui` shows the reset success message before it activates the session. */
export const RESET_SUCCESS_MS = 2000;

export const forgotPasswordHeading = () => screen.findByRole('heading', { name: 'Forgot Password?' });
export const resetCodeHeading = () => screen.findByRole('heading', { name: 'Reset password' });
export const resetCodeField = () => screen.getByRole('textbox', { name: 'Reset password code' });
export const newPasswordHeading = () => screen.findByRole('heading', { name: 'Set new password' });
export const newPasswordField = () => screen.getByLabelText('New password', { selector: 'input' });
export const confirmPasswordField = () => screen.getByLabelText('Confirm password', { selector: 'input' });
export const resetPasswordButton = () => screen.getByRole('button', { name: 'Reset Password' });

export async function openForgotPassword(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
  await forgotPasswordHeading();
}

export async function enterResetCode(user: ReturnType<typeof userEvent.setup>, code = VERIFICATION_CODE) {
  await codeSent();
  await user.click(resetCodeField());
  await user.keyboard(code);
}

/** From the password card: Forgot password?, the reset by email, and the right code, as far as the new password form. */
export async function resetToNewPassword(user: ReturnType<typeof userEvent.setup>) {
  await openForgotPassword(user);
  await user.click(screen.getByRole('button', { name: 'Reset your password' }));
  await resetCodeHeading();
  await enterResetCode(user);
  await newPasswordHeading();
}

export async function submitNewPassword(
  user: ReturnType<typeof userEvent.setup>,
  password = RESET_PASSWORD,
  confirmation = password,
) {
  await user.type(newPasswordField(), password);
  await user.type(confirmPasswordField(), confirmation);
  await user.click(resetPasswordButton());
}

/** Runs out the reset success message on fake timers, so the session activates. */
export async function waitOutResetSuccess() {
  await act(() => vi.advanceTimersByTimeAsync(RESET_SUCCESS_MS));
}
