import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { holdRequests } from '../../../__tests__/feature/fake-fapi';
import type { FakeSignInUser } from '../../../__tests__/feature/fake-fapi/sign-in';
import { fapiClient } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignIn } from '../sign-in';
import type { SignInProps } from '../sign-in.types';
import {
  ACTIVATION,
  codeSent,
  EMAIL,
  emailCodeHeading,
  enterSecondFactorCode,
  newPasswordHeading,
  openForgotPassword,
  PASSWORD,
  passwordField,
  passwordHeading,
  renderSignIn,
  RESET_BY_EMAIL,
  RESET_SUCCESS,
  resetToNewPassword,
  screenOf,
  sessionOf,
  startHeading,
  submitIdentifier,
  submitNewPassword,
  submitPassword,
  totpHeading,
  visit,
  waitOutResetSuccess,
} from './sign-in.fixtures';

const PATH_ROUTING: SignInProps = { routing: 'path', path: '/sign-in' };
const URL = '/sign-in/reset-password';
const RESET_NOTICE = 'We need to verify your identity before resetting your password.';

async function passwordCardFor(user: FakeSignInUser) {
  visit('/sign-in');
  const rendered = await renderSignIn(
    { signIn: { users: { [EMAIL]: { password: PASSWORD, ...user } } } },
    PATH_ROUTING,
  );
  await submitIdentifier(rendered.user);
  await passwordHeading();
  return rendered;
}

async function reload(unmount: () => void, url?: string) {
  unmount();
  resetAuthSignals();
  if (url) {
    visit(url);
  }
  await renderWithClerk(<SignIn {...PATH_ROUTING} />);
}

describe('the new password form in path routing', () => {
  it('shows the form at /sign-in/reset-password and keeps the success message there until the session is active', async () => {
    const { user, navigate } = await passwordCardFor({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);
    expect(window.location.pathname).toBe(URL);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => vi.useRealTimers());

    const activation = holdRequests('post', ACTIVATION);
    await submitNewPassword(user);
    expect(await screen.findByText(RESET_SUCCESS)).toBeInTheDocument();
    await waitOutResetSuccess();
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    expect(window.location.pathname).toBe(URL);

    activation.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(window.location.pathname).toBe(URL);
  });

  it('moves to /sign-in/factor-two after a reset that needs a second factor, and browser Back says the reset waits on it', async () => {
    const { user, navigate, fapi } = await passwordCardFor({ firstFactors: RESET_BY_EMAIL, secondFactors: ['totp'] });
    await resetToNewPassword(user);
    await submitNewPassword(user);
    await totpHeading();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in/factor-two'));

    act(() => window.history.back());

    await waitFor(() => expect(window.location.pathname).toBe(URL));
    const card = screenOf(await newPasswordHeading());
    expect(card.getByText(RESET_NOTICE)).toBeInTheDocument();
    expect(card.queryByLabelText('New password', { selector: 'input' })).toBeNull();
    await user.click(card.getByRole('button', { name: 'Continue' }));
    expect(await totpHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in/factor-two'));
    await enterSecondFactorCode(user);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(fapi.signIn.passwordResets).toHaveLength(1);
  });

  it('keeps the emailed code when the card returns to factor-two, and leaves for start on its Back', async () => {
    const { user, fapi } = await passwordCardFor({ firstFactors: RESET_BY_EMAIL, secondFactors: ['email_code'] });
    await resetToNewPassword(user);
    await submitNewPassword(user);
    await emailCodeHeading();
    await codeSent();

    act(() => window.history.back());
    await user.click(screenOf(await newPasswordHeading()).getByRole('button', { name: 'Continue' }));

    expect(await emailCodeHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in/factor-two'));
    expect(fapi.signIn.secondFactorPreparations).toHaveLength(1);

    act(() => window.history.back());
    await user.click(screenOf(await newPasswordHeading()).getByRole('button', { name: 'Back' }));

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
  });

  it('says the reset waits on its second factor after a reload at /sign-in/reset-password', async () => {
    const { user, unmount } = await passwordCardFor({ firstFactors: RESET_BY_EMAIL, secondFactors: ['totp'] });
    await resetToNewPassword(user);
    await submitNewPassword(user);
    await totpHeading();

    await reload(unmount, URL);

    const card = screenOf(await newPasswordHeading());
    expect(card.getByText(RESET_NOTICE)).toBeInTheDocument();
    expect(card.queryByLabelText('New password', { selector: 'input' })).toBeNull();
    expect(window.location.pathname).toBe(URL);
  });

  it('leaves for start on browser Back from the form, since the reset code is used', async () => {
    const { user, fapi } = await passwordCardFor({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);
    expect(window.location.pathname).toBe(URL);

    act(() => window.history.back());

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
    expect(fapi.signIn.attempts).toHaveLength(1);
  });

  it('shows the form after a reload at /sign-in/factor-one with a new password pending', async () => {
    const { user, unmount } = await passwordCardFor({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);

    await reload(unmount, '/sign-in/factor-one');

    expect(await newPasswordHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(URL));
  });

  it('leaves one history entry when a required new password moves to factor-two', async () => {
    const { user } = await passwordCardFor({ requiresNewPassword: true, secondFactors: ['totp'] });
    await submitPassword(user);
    await newPasswordHeading();
    await submitNewPassword(user);
    await totpHeading();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in/factor-two'));

    act(() => window.history.back());

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
  });

  it('shows the form again after a reload with a new password pending', async () => {
    const { user, fapi, unmount } = await passwordCardFor({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);

    await reload(unmount);

    expect(await newPasswordHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe(URL);
    expect(fapi.signIn.creations).toHaveLength(1);
  });

  it('shows the form after a reload when the sign-in requires a new password', async () => {
    const { user, unmount } = await passwordCardFor({ requiresNewPassword: true });
    await user.type(passwordField(), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await newPasswordHeading();

    await reload(unmount);

    expect(await newPasswordHeading()).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('For security reasons, it is required to reset your password.');
  });

  it('returns to the password card after a reload on factor-one with the forgot-password list open', async () => {
    const { user, unmount } = await passwordCardFor({ firstFactors: RESET_BY_EMAIL });
    await openForgotPassword(user);
    expect(window.location.pathname).toBe('/sign-in/factor-one');

    await reload(unmount);

    expect(await passwordHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in/factor-one');
  });
});

describe('opening /sign-in/reset-password with no new password pending', () => {
  it('replaces it with start for a signed-out visitor', async () => {
    visit(`${URL}?keep=1`);
    const entries = window.history.length;
    await renderSignIn({}, PATH_ROUTING);

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
    expect(window.location.search).toBe('?keep=1');
    expect(window.history.length).toBe(entries);
  });

  it('replaces it with start while the sign-in still needs its first factor', async () => {
    const { unmount } = await passwordCardFor({});

    await reload(unmount, URL);

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
  });

  it('replaces it with factor-two when a second factor follows a password, with no reset under way', async () => {
    const { user, unmount } = await passwordCardFor({ secondFactors: ['totp'] });
    await user.type(passwordField(), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await totpHeading();

    await reload(unmount, URL);

    expect(await totpHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in/factor-two'));
    expect(screen.queryByRole('heading', { name: 'Set new password' })).toBeNull();
  });

  it('sends a signed-in visitor to the after-sign-in URL without showing the form, in multi-session mode too', async () => {
    visit(URL);
    const { navigate } = await renderSignIn(
      { client: fapiClient([sessionOf('sess_existing', 'grace@example.com')]) },
      { ...PATH_ROUTING, fallbackRedirectUrl: '/welcome' },
    );

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading')).toBeNull();
  });
});

describe('the legacy link to the new password form', () => {
  it('opens the form from <signInUrl>#/reset-password, which the OAuth callback builds with no resetPasswordUrl', async () => {
    const { user, fapi, unmount } = await passwordCardFor({ firstFactors: RESET_BY_EMAIL });
    await resetToNewPassword(user);

    await reload(unmount, '/sign-in#/reset-password');

    expect(await newPasswordHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(URL));
    expect(window.location.hash).toBe('');
    expect(fapi.signIn.creations).toHaveLength(1);
  });

  it('shows start from the link when no new password is pending', async () => {
    visit('/sign-in#/reset-password');
    await renderSignIn({}, PATH_ROUTING);

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
    expect(window.location.hash).toBe('');
  });
});
