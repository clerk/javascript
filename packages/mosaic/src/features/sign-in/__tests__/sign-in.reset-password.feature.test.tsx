import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { type FakeFapiSeed, holdRequests } from '../../../__tests__/feature/fake-fapi';
import { BACKUP_CODE, type FakeSignInUser } from '../../../__tests__/feature/fake-fapi/sign-in';
import { fapiEnvironment } from '../../../__tests__/feature/fapi';
import type { SignInProps } from '../sign-in';
import {
  ACTIVATION,
  backupCodeHeading,
  CODE_ATTEMPT,
  confirmPasswordField,
  continueButton,
  EMAIL,
  emailCodeHeading,
  enterCode,
  enterResetCode,
  enterSecondFactorCode,
  methodsHeading,
  newPasswordField,
  newPasswordHeading,
  openForgotPassword,
  PASSWORD,
  passwordField,
  passwordHeading,
  phoneCodeHeading,
  renderSignIn,
  RESET_BY_EMAIL,
  RESET_PASSWORD,
  RESET_SUCCESS,
  resetCodeField,
  resetCodeHeading,
  resetPasswordButton,
  resetToNewPassword,
  startHeading,
  submitIdentifier,
  submitNewPassword,
  submitPassword,
  totpHeading,
  waitOutResetSuccess,
} from './sign-in.fixtures';

const SIGN_IN_ID = 'sia_identifier_1';
const EMAIL_ID = 'idn_sign_in_email';
const PHONE_ID = 'idn_sign_in_phone';

const RESET_PASSWORD_ATTEMPT = '/v1/client/sign_ins/:id/reset_password';
const signOutOfOtherDevices = () => screen.getByRole('checkbox', { name: 'Sign out of all other devices' });

function useFakeTimers() {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  onTestFinished(() => vi.useRealTimers());
}

async function passwordCard(user: FakeSignInUser, seed: FakeFapiSeed = {}, props: SignInProps = {}) {
  const rendered = await renderSignIn(
    { ...seed, signIn: { users: { [EMAIL]: { password: PASSWORD, ...user } } } },
    props,
  );
  await submitIdentifier(rendered.user);
  await passwordHeading();
  return rendered;
}

function cardText(heading: string) {
  const card = screen.getByRole('heading', { name: heading }).closest('.cl-card-root') as HTMLElement;
  return [...card.querySelectorAll('button, [role="separator"]')].map(element => element.textContent);
}

describe('opening forgot password from the password card', () => {
  it('lists the reset first, then the other methods, with Back and Get help', async () => {
    const { user } = await passwordCard({ firstFactors: RESET_BY_EMAIL });

    await openForgotPassword(user);

    expect(cardText('Forgot Password?')).toEqual([
      'Reset your password',
      'Or, sign in with another method',
      'Email code to ada@example.com',
      'Back',
      'Get help',
    ]);
  });

  it('opens the method list when the sign-in has no reset code', async () => {
    const { user } = await passwordCard({ firstFactors: ['password', 'email_code'] });

    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));

    expect(await methodsHeading()).toBeInTheDocument();
  });

  it('offers no Forgot password? when the sign-in has no reset code and no other method', async () => {
    await passwordCard({ firstFactors: ['password'] });

    expect(screen.queryByRole('button', { name: 'Forgot password?' })).toBeNull();
  });

  it('returns to an empty password card on Back', async () => {
    const { user } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await user.type(passwordField(), 'half-typed');

    await openForgotPassword(user);
    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(await passwordHeading()).toBeInTheDocument();
    expect(passwordField()).toHaveValue('');
  });

  it('opens the chosen method from the list', async () => {
    const { user, fapi } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await openForgotPassword(user);

    await user.click(screen.getByRole('button', { name: 'Email code to ada@example.com' }));

    expect(await emailCodeHeading()).toBeInTheDocument();
    await waitFor(() =>
      expect(fapi.signIn.preparations).toEqual([
        { signInId: SIGN_IN_ID, strategy: 'email_code', identificationId: EMAIL_ID },
      ]),
    );
  });
});

describe('getting a reset code', () => {
  it('sends the code to the email address and shows the reset code card', async () => {
    const { user, fapi } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await openForgotPassword(user);

    await user.click(screen.getByRole('button', { name: 'Reset your password' }));

    expect(await resetCodeHeading()).toBeInTheDocument();
    expect(screen.getByText('First, enter the code sent to your email address')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    await waitFor(() =>
      expect(fapi.signIn.preparations).toEqual([
        { signInId: SIGN_IN_ID, strategy: 'reset_password_email_code', identificationId: EMAIL_ID },
      ]),
    );
    expect(screen.queryByRole('button', { name: 'Use another method' })).toBeNull();
  });

  it('sends the code by SMS when the reset code goes to the phone', async () => {
    const { user, fapi } = await passwordCard({ firstFactors: ['password', 'reset_password_phone_code'] });
    await openForgotPassword(user);

    await user.click(screen.getByRole('button', { name: 'Reset your password' }));

    expect(await resetCodeHeading()).toBeInTheDocument();
    expect(screen.getByText('First, enter the code sent to your phone')).toBeInTheDocument();
    await waitFor(() =>
      expect(fapi.signIn.preparations).toEqual([
        { signInId: SIGN_IN_ID, strategy: 'reset_password_phone_code', identificationId: PHONE_ID },
      ]),
    );
  });

  it('keeps a wrong code in the field, marked invalid, on the reset code card', async () => {
    const { user, fapi } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await openForgotPassword(user);
    await user.click(screen.getByRole('button', { name: 'Reset your password' }));
    await resetCodeHeading();

    await enterResetCode(user, '111111');

    expect(await screen.findByText('Incorrect code')).toBeInTheDocument();
    expect(resetCodeField()).toHaveValue('111111');
    expect(resetCodeField()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('heading', { name: 'Reset password' })).toBeInTheDocument();
    expect(fapi.signIn.attempts).toEqual([{ signInId: SIGN_IN_ID, strategy: 'reset_password_email_code' }]);
  });

  it('shows a lockout above the reset code card and keeps it', async () => {
    const { user, navigate } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await openForgotPassword(user);
    await user.click(screen.getByRole('button', { name: 'Reset your password' }));
    await resetCodeHeading();
    const attempt = holdRequests('post', CODE_ATTEMPT, {}, { once: true });

    await enterResetCode(user);
    await waitFor(() => expect(attempt.requests).toHaveLength(1));
    attempt.fail('user_locked', 'Your account is locked.');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Your account is locked.'));
    expect(screen.getByRole('heading', { name: 'Reset password' })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('never starts on a reset code: start stays as it was and no code is sent', async () => {
    const { user, fapi, navigate } = await renderSignIn({
      environment: fapiEnvironment({ display_config: { preferred_sign_in_strategy: 'otp' } }),
      signIn: { users: { [EMAIL]: { password: PASSWORD, firstFactors: ['password', 'reset_password_email_code'] } } },
    });

    await submitIdentifier(user);
    await waitFor(() => expect(fapi.signIn.creations).toHaveLength(1));

    await waitFor(() => expect(continueButton()).not.toHaveAttribute('aria-busy', 'true'));
    expect(screen.getByRole('heading', { name: 'Sign in to Acme' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Reset password' })).toBeNull();
    expect(fapi.signIn.preparations).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('leaves for start from the reset code card with the identity edit', async () => {
    const { user } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await openForgotPassword(user);
    await user.click(screen.getByRole('button', { name: 'Reset your password' }));
    await resetCodeHeading();

    await user.click(
      within(screen.getByRole('heading', { name: 'Reset password' }).closest('.cl-card-root') as HTMLElement).getByRole(
        'button',
        { name: 'Edit identifier' },
      ),
    );

    expect(await screen.findByRole('heading', { name: 'Sign in to Acme' })).toBeInTheDocument();
  });
});

describe('setting a new password', () => {
  it('signs in with the new password after the reset code, showing the success message first', async () => {
    const { user, navigate, fapi } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);
    expect(signOutOfOtherDevices()).toBeChecked();
    expect(screen.queryByRole('alert')?.textContent ?? '').toBe('');
    useFakeTimers();
    const activation = holdRequests('post', ACTIVATION);

    await submitNewPassword(user);

    expect(await screen.findByText(RESET_SUCCESS)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Set new password' })).toBeInTheDocument();
    expect(activation.requests).toHaveLength(0);
    await waitOutResetSuccess();
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    expect(screen.getByText(RESET_SUCCESS)).toBeInTheDocument();
    activation.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(fapi.signIn.attempts).toEqual([{ signInId: SIGN_IN_ID, strategy: 'reset_password_email_code' }]);
    expect(fapi.signIn.passwordResets).toEqual([
      { signInId: SIGN_IN_ID, password: RESET_PASSWORD, signOutOfOtherSessions: 'true' },
    ]);
  });

  it('signs in after a reset code sent by SMS', async () => {
    const { user, navigate, fapi } = await passwordCard({ firstFactors: ['password', 'reset_password_phone_code'] });
    await openForgotPassword(user);
    await user.click(screen.getByRole('button', { name: 'Reset your password' }));
    await resetCodeHeading();
    await enterResetCode(user);
    await newPasswordHeading();
    useFakeTimers();

    await submitNewPassword(user);
    await screen.findByText(RESET_SUCCESS);
    await waitOutResetSuccess();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(fapi.signIn.attempts).toEqual([{ signInId: SIGN_IN_ID, strategy: 'reset_password_phone_code' }]);
    expect(fapi.signIn.passwordResets).toHaveLength(1);
  });

  it('sends the checkbox off when the user unticks it', async () => {
    const { user, fapi } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);

    await user.click(signOutOfOtherDevices());
    await submitNewPassword(user);

    await screen.findByText(RESET_SUCCESS);
    expect(fapi.signIn.passwordResets).toEqual([
      { signInId: SIGN_IN_ID, password: RESET_PASSWORD, signOutOfOtherSessions: 'false' },
    ]);
  });

  it('checks the new password while it is typed', async () => {
    const { user } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);

    await user.type(newPasswordField(), 'abc');

    await waitFor(() =>
      expect(newPasswordField()).toHaveAccessibleDescription('Your password must contain 8 or more characters.'),
    );
  });

  it('keeps Reset Password disabled until the passwords match, and says when they do not', async () => {
    const { user, fapi } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);
    expect(resetPasswordButton()).toHaveAttribute('aria-disabled', 'true');

    await user.type(newPasswordField(), RESET_PASSWORD);
    await user.type(confirmPasswordField(), 'something-else-1');
    await user.click(newPasswordField());

    await waitFor(() => expect(confirmPasswordField()).toHaveAccessibleDescription('Passwords don’t match.'));
    expect(confirmPasswordField()).toHaveAttribute('aria-invalid', 'true');
    expect(resetPasswordButton()).toHaveAttribute('aria-disabled', 'true');
    await user.click(resetPasswordButton());
    expect(fapi.signIn.passwordResets).toEqual([]);

    await user.clear(confirmPasswordField());
    await user.type(confirmPasswordField(), RESET_PASSWORD);
    expect(resetPasswordButton()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('shows a password FAPI refuses under the new password and keeps the form', async () => {
    const { user, fapi } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);

    await submitNewPassword(user, 'short1');

    await waitFor(() => expect(newPasswordField()).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByText('Your password is too short. It must be at least 8 characters long.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Set new password' })).toBeInTheDocument();
    expect(fapi.signIn.passwordResets).toHaveLength(1);
  });

  it('shows a lockout above the form and keeps it', async () => {
    const { user, navigate } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);
    const reset = holdRequests('post', RESET_PASSWORD_ATTEMPT, {}, { once: true });

    await submitNewPassword(user);
    await waitFor(() => expect(reset.requests).toHaveLength(1));
    reset.fail('user_locked', 'Your account is locked. You will be able to try again in 30 minutes.');

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Your account is locked. You will be able to try again in 30 minutes.',
      ),
    );
    expect(screen.getByRole('heading', { name: 'Set new password' })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('goes to start from Back', async () => {
    const { user } = await passwordCard({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);

    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(await startHeading()).toBeInTheDocument();
  });
});

describe('a new password the sign-in requires', () => {
  it('says the password must be reset, hides the checkbox and still signs out of other devices', async () => {
    const { user, fapi } = await passwordCard({ requiresNewPassword: true });

    await submitPassword(user);

    expect(await newPasswordHeading()).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('For security reasons, it is required to reset your password.');
    expect(screen.queryByRole('checkbox', { name: 'Sign out of all other devices' })).toBeNull();
    await submitNewPassword(user);
    await screen.findByText(RESET_SUCCESS);
    expect(fapi.signIn.passwordResets).toEqual([
      { signInId: SIGN_IN_ID, password: RESET_PASSWORD, signOutOfOtherSessions: 'true' },
    ]);
  });
});

describe('a second factor after the reset', () => {
  type User = Awaited<ReturnType<typeof renderSignIn>>['user'];
  const RESET_NOTICE = 'We need to verify your identity before resetting your password.';

  it.each([
    ['the authenticator app', 'totp', totpHeading, RESET_NOTICE, enterSecondFactorCode],
    ['an SMS code', 'phone_code', phoneCodeHeading, RESET_NOTICE, enterCode],
    ['an email code', 'email_code', emailCodeHeading, RESET_NOTICE, enterCode],
    [
      'a backup code',
      'backup_code',
      backupCodeHeading,
      null,
      async (user: User) => {
        await user.type(screen.getByRole('textbox', { name: 'Backup code' }), BACKUP_CODE);
        await user.click(continueButton());
      },
    ],
  ] as const)(
    'asks for %s with the reset copy, then shows the success message and signs in',
    async (_name, strategy, heading, notice, enterSecondFactor) => {
      const { user, navigate, fapi } = await passwordCard({ firstFactors: RESET_BY_EMAIL, secondFactors: [strategy] });
      await resetToNewPassword(user);

      await submitNewPassword(user);

      expect(await heading()).toBeInTheDocument();
      expect(screen.getByText('to reset your password')).toBeInTheDocument();
      if (notice) {
        expect(screen.getByText(notice)).toBeInTheDocument();
      } else {
        expect(screen.queryByText(RESET_NOTICE)).toBeNull();
      }
      useFakeTimers();
      const activation = holdRequests('post', ACTIVATION);
      await enterSecondFactor(user);
      expect(await screen.findByText(RESET_SUCCESS)).toBeInTheDocument();
      expect(activation.requests).toHaveLength(0);
      await waitOutResetSuccess();
      await waitFor(() => expect(activation.requests).toHaveLength(1));
      activation.release();
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
      expect(fapi.signIn.secondFactorAttempts).toEqual([{ signInId: SIGN_IN_ID, strategy }]);
    },
  );

  it('keeps the old password when the reset is left at its second factor, as FAPI sets it with the session', async () => {
    const { user } = await passwordCard({ firstFactors: RESET_BY_EMAIL, secondFactors: ['totp'] });
    await resetToNewPassword(user);
    await submitNewPassword(user);
    await totpHeading();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    await startHeading();
    await submitIdentifier(user);
    await passwordHeading();
    await submitPassword(user, RESET_PASSWORD);
    expect(await screen.findByText('Password is incorrect.')).toBeInTheDocument();

    await user.clear(passwordField());
    await submitPassword(user);
    expect(await totpHeading()).toBeInTheDocument();
  });

  it('keeps the usual copy and signs in at once when the second factor follows a password', async () => {
    const { user, navigate } = await passwordCard({ secondFactors: ['totp'] });
    await submitPassword(user);
    await totpHeading();

    expect(screen.queryByText('to reset your password')).toBeNull();
    await enterSecondFactorCode(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(screen.queryByText(RESET_SUCCESS)).toBeNull();
  });
});

const PWNED_MESSAGE =
  'This password has been found as part of a breach and can not be used, please reset your password.';
const COMPROMISED_MESSAGE =
  'Your password may be compromised. To protect your account, please continue with an alternative sign-in method. You will be required to reset your password after signing in.';
const compromisedHeading = () => screen.findByRole('heading', { name: 'Password compromised' });

describe('a password found in a breach', () => {
  it('lists the reset first and the other methods, with the reason and no Back', async () => {
    const { user, fapi } = await passwordCard({ firstFactors: RESET_BY_EMAIL, passwordRejection: 'pwned' });

    await submitPassword(user);

    expect(await compromisedHeading()).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(PWNED_MESSAGE);
    expect(cardText('Password compromised')).toEqual([
      'Reset your password',
      'Or, sign in with another method',
      'Email code to ada@example.com',
      'Get help',
    ]);
    expect(fapi.signIn.attempts).toEqual([{ signInId: SIGN_IN_ID, strategy: 'password' }]);
  });

  it('resets the password from the list and signs in', async () => {
    const { user, navigate } = await passwordCard({ firstFactors: RESET_BY_EMAIL, passwordRejection: 'pwned' });
    await submitPassword(user);
    await compromisedHeading();

    await user.click(screen.getByRole('button', { name: 'Reset your password' }));
    await resetCodeHeading();
    await enterResetCode(user);
    await newPasswordHeading();
    useFakeTimers();
    await submitNewPassword(user);
    await screen.findByText(RESET_SUCCESS);
    await waitOutResetSuccess();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });

  it('lists only the other methods when the sign-in has no reset code', async () => {
    const { user } = await passwordCard({ firstFactors: ['password', 'email_code'], passwordRejection: 'pwned' });

    await submitPassword(user);

    await compromisedHeading();
    expect(cardText('Password compromised')).toEqual(['Email code to ada@example.com', 'Get help']);
  });
});

describe('a password the instance marks compromised', () => {
  it('lists the other methods with the reason, and no reset or Back', async () => {
    const { user } = await passwordCard({ firstFactors: RESET_BY_EMAIL, passwordRejection: 'compromised' });

    await submitPassword(user);

    expect(await compromisedHeading()).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(COMPROMISED_MESSAGE);
    expect(cardText('Password compromised')).toEqual(['Email code to ada@example.com', 'Get help']);
  });

  it('signs in with another method from the list', async () => {
    const { user, fapi } = await passwordCard({ firstFactors: RESET_BY_EMAIL, passwordRejection: 'compromised' });
    await submitPassword(user);
    await compromisedHeading();

    await user.click(screen.getByRole('button', { name: 'Email code to ada@example.com' }));

    expect(await emailCodeHeading()).toBeInTheDocument();
    await waitFor(() =>
      expect(fapi.signIn.preparations).toEqual([
        { signInId: SIGN_IN_ID, strategy: 'email_code', identificationId: EMAIL_ID },
      ]),
    );
  });
});
