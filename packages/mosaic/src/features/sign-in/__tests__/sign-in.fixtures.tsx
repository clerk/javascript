import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { onTestFinished, vi } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { type FakeFapiSeed, serveFapi } from '../../../__tests__/feature/fake-fapi';
import { VERIFICATION_CODE } from '../../../__tests__/feature/fake-fapi/shared';
import type { FakeSignInFirstFactor } from '../../../__tests__/feature/fake-fapi/sign-in';
import { fapiEmailAddress, fapiEnvironment, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { mfaEnvironment } from '../../user-profile/user-profile-mfa-section/__tests__/mfa-feature-setup';
import { SignIn } from '../sign-in';
import type { SignInProps } from '../sign-in.types';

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

/** The text of each button and divider in the card under `heading`, in the order drawn. */
export function cardText(heading: string) {
  const card = screen.getByRole('heading', { name: heading }).closest('.cl-card-root');
  return [...(card?.querySelectorAll('button, [role="separator"]') ?? [])].map(element => element.textContent);
}

/** A password user whose sign-in lists a reset code by email and an email code. */
export const RESET_BY_EMAIL: readonly FakeSignInFirstFactor[] = ['password', 'reset_password_email_code', 'email_code'];
export const RESET_PASSWORD = 'new-horse-battery';
export const RESET_SUCCESS = 'Your password was successfully changed. Signing you in, please wait a moment.';
const RESET_SUCCESS_MS = 2000;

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

const provider = (strategy: string, name: string) => ({
  enabled: true,
  required: false,
  authenticatable: true,
  strategy,
  name,
  logo_url: null,
});

export const PROVIDER_PAGE = 'https://oauth.example/authorize?strategy=oauth_google';

/** An instance with Google, GitHub and a custom provider, listed out of `ui`'s order. */
export const socialEnvironment = () =>
  fapiEnvironment({
    user_settings: {
      social: {
        oauth_google: provider('oauth_google', 'Google'),
        oauth_custom_acme: provider('oauth_custom_acme', 'Acme'),
        oauth_github: provider('oauth_github', 'GitHub'),
      },
    },
  });

export const googleButton = () => screen.findByRole('button', { name: /^Continue with Google/ });
export const loadingCard = () => screen.findByRole('progressbar', { name: 'Loading…' });

type Rendered = Awaited<ReturnType<typeof renderSignIn>>;

/** Renders sign-in on an instance with social providers and clicks Google, up to the browser leaving for it. */
export async function startWithGoogle(
  seed: FakeFapiSeed = {},
  props: SignInProps = {},
  options?: Parameters<typeof renderWithClerk>[1],
) {
  const rendered = await renderSignIn({ environment: socialEnvironment(), ...seed }, props, options);
  const leave = vi.spyOn(rendered.clerk, '__internal_windowNavigate').mockImplementation(() => {});
  await rendered.user.click(await googleButton());
  await waitFor(() => {
    if (leave.mock.calls.length === 0) {
      throw new Error('The browser has not left for the provider');
    }
  });
  return { ...rendered, leave };
}

/** Plays the provider sending the browser back: a new page on the return URL the sign-in gave it. */
export async function returnFromGoogle(
  { fapi, unmount }: Pick<Rendered, 'fapi' | 'unmount'>,
  props: SignInProps = {},
  options?: Parameters<typeof renderWithClerk>[1],
  ui: ReactElement = <SignIn {...props} />,
) {
  const callback = new URL(fapi.signIn.creations.at(-1)?.get('redirect_url') ?? '');
  return openAfterGoogle({ fapi, unmount }, `${callback.pathname}${callback.search}${callback.hash}`, options, ui);
}

/** Plays the provider's answer reaching the sign-in, then a new page on `url`, which need not be the return URL. */
export async function openAfterGoogle(
  { fapi, unmount }: Pick<Rendered, 'fapi' | 'unmount'>,
  url: string,
  options?: Parameters<typeof renderWithClerk>[1],
  ui: ReactElement = <SignIn />,
) {
  unmount();
  resetAuthSignals();
  fapi.signIn.returnFromOAuth();
  visit(url);
  const view = await renderWithClerk(ui, options);
  return { ...view, fapi, user: userEvent.setup() };
}

/** Starts with Google and comes back from it, as one journey. */
export async function signInWithGoogle(
  seed: FakeFapiSeed,
  props: SignInProps = {},
  options?: Parameters<typeof renderWithClerk>[1],
) {
  const started = await startWithGoogle(seed, props, options);
  return returnFromGoogle(started, props, options);
}

export const CHOOSE_ORGANIZATION_TASK = [{ key: 'choose-organization' as const }];
export const RESET_PASSWORD_TASK = [{ key: 'reset-password' as const }];
export const SETUP_MFA_TASK = [{ key: 'setup-mfa' as const }];
const TASK_NEW_PASSWORD = 'new-password-123';

/**
 * The password user, whose session finishes with `sessionTasks` pending. Clerk asks for two-step setup only on an
 * instance that uses a second factor, so that task gets one.
 */
export const withTasks = (
  sessionTasks: Array<{ key: 'choose-organization' | 'reset-password' | 'setup-mfa' }>,
): FakeFapiSeed => ({
  ...(sessionTasks.some(task => task.key === 'setup-mfa') ? { environment: mfaEnvironment() } : {}),
  signIn: { users: { [EMAIL]: { password: PASSWORD } }, oauth: { oauth_google: { identifier: EMAIL } }, sessionTasks },
});

export const taskHeading = () => screen.findByRole('heading', { name: 'Create organization' });
export const resetTaskHeading = () => screen.findByRole('heading', { name: 'Reset your password' });
export const setupMfaHeading = () => screen.findByRole('heading', { name: 'Set up two-step verification' });
export const AUTHENTICATOR_ENABLED = 'Authenticator app verification enabled';

/** Adds an authenticator app on the two-step verification task, which shows its backup codes. */
export async function setUpAuthenticator(user: Rendered['user']) {
  await user.click(await screen.findByRole('button', { name: /Authenticator app/ }));
  await user.type(await screen.findByRole('textbox', { name: 'Verification code' }), '123456');
  await screen.findByRole('heading', { name: AUTHENTICATOR_ENABLED });
}

/** Saves a new password on the reset-password task. */
export async function setNewPassword(user: Rendered['user']) {
  await user.type(await screen.findByLabelText('New password'), TASK_NEW_PASSWORD);
  await user.type(screen.getByLabelText('Confirm password'), TASK_NEW_PASSWORD);
  await user.click(screen.getByRole('button', { name: 'Reset password' }));
}

// A host router can settle its navigation before the next page renders, so `navigate` never settles here and the page
// changes only where a test pushes the URL.
export function holdNavigation(navigate: Rendered['navigate']) {
  navigate.mockImplementation(() => new Promise(() => {}));
}

/** Opens `page`, then signs the password user in with `tasks` pending, the organization task by default. */
export async function signInToTask(
  page: string,
  props: SignInProps = {},
  options?: Parameters<typeof renderWithClerk>[1],
  tasks: Parameters<typeof withTasks>[0] = CHOOSE_ORGANIZATION_TASK,
) {
  visit(page);
  const rendered = await renderSignIn(withTasks(tasks), props, options);
  await submitIdentifier(rendered.user);
  await passwordHeading();
  await submitPassword(rendered.user);
  return rendered;
}
