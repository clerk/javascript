import { screen, waitFor, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { FakeFapiSeed } from '../../../__tests__/feature/fake-fapi';
import { VERIFICATION_CODE } from '../../../__tests__/feature/fake-fapi/shared';
import type { FakeSignInFirstFactor, FakeSignInUser } from '../../../__tests__/feature/fake-fapi/sign-in';
import {
  codeSent,
  EMAIL,
  emailCodeHeading,
  methodsHeading,
  PASSWORD,
  passwordField,
  passwordHeading,
  renderSignIn,
  submitIdentifier,
} from './sign-in.fixtures';

const SIGN_IN_ID = 'sia_identifier_1';
const EMAIL_ID = 'idn_sign_in_email';
const PHONE_ID = 'idn_sign_in_phone';

const RESET_BY_EMAIL: readonly FakeSignInFirstFactor[] = ['password', 'reset_password_email_code', 'email_code'];

const forgotPasswordHeading = () => screen.findByRole('heading', { name: 'Forgot Password?' });
const resetCodeHeading = () => screen.findByRole('heading', { name: 'Reset password' });
const resetCodeField = () => screen.getByRole('textbox', { name: 'Reset password code' });

async function enterResetCode(user: ReturnType<typeof userEvent.setup>, code = VERIFICATION_CODE) {
  await codeSent();
  await user.click(resetCodeField());
  await user.keyboard(code);
}

/** Signs in with the identifier as far as the password card. */
async function passwordCard(user: FakeSignInUser, seed: FakeFapiSeed = {}) {
  const rendered = await renderSignIn({ ...seed, signIn: { users: { [EMAIL]: { password: PASSWORD, ...user } } } });
  await submitIdentifier(rendered.user);
  await passwordHeading();
  return rendered;
}

async function openForgotPassword(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
  await forgotPasswordHeading();
}

function cardText(heading: string) {
  const card = screen.getByRole('heading', { name: heading }).closest('.cl-card-root') as HTMLElement;
  return [...card.querySelectorAll('button, .cl-separator')].map(element => element.textContent);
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
