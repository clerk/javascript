import { warnings } from '@clerk/shared/internal/clerk-js/warnings';
import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { holdRequests, signInCodeFor, VERIFICATION_CODE } from '../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiEnvironment } from '../../../__tests__/feature/fapi';
import {
  ACTIVATION,
  CODE_ATTEMPT,
  CODE_SEND,
  codeField,
  codeSent,
  continueButton,
  EMAIL,
  EMAIL_CODE_USERS,
  emailCodeHeading,
  enterCode,
  helpHeading,
  methodsHeading,
  PASSWORD,
  passwordField,
  passwordHeading,
  renderSignIn,
  sessionOf,
  startHeading,
  submitIdentifier,
  submitPassword,
  visit,
} from './sign-in.fixtures';

const ACTIVATION_ERROR = 'The session could not be activated.';

function captureNavigations(): string[] {
  const navigation = (window as unknown as { navigation: EventTarget }).navigation;
  const urls: string[] = [];
  const onNavigate = (event: Event) => {
    urls.push((event as Event & { destination: { url: string } }).destination.url);
    event.preventDefault();
  };
  navigation.addEventListener('navigate', onNavigate);
  onTestFinished(() => navigation.removeEventListener('navigate', onNavigate));
  return urls;
}

function signUpMode(mode: 'public' | 'restricted' | 'waitlist') {
  const environment = fapiEnvironment();
  return fapiEnvironment({ user_settings: { sign_up: { ...environment.user_settings.sign_up, mode } } });
}

describe('signing in with an email address and a password', () => {
  it('sends the password to the sign-in the email started, activates the session and lands on the after-sign-in URL', async () => {
    const { user, navigate, fapi } = await renderSignIn();

    await submitIdentifier(user);
    await passwordHeading();
    const activation = holdRequests('post', ACTIVATION);
    await submitPassword(user);
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    activation.release();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(fapi.signIn.creations.map(body => body.get('identifier'))).toEqual([EMAIL]);
    expect(fapi.signIn.attempts).toEqual([{ signInId: 'sia_identifier_1', strategy: 'password' }]);
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Enter your password' })).toBeNull());
  });

  it('signs the user in when the next page fails to open', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { clerk, fapi, user, navigate } = await renderSignIn();
    const failure = new Error('Navigation failed');
    navigate.mockRejectedValueOnce(failure);

    await submitIdentifier(user);
    await passwordHeading();
    await submitPassword(user);

    await waitFor(() => expect(clerk.session?.id).toBe(fapi.client.sessions[0]?.id));
    expect(clerk.user).toBeTruthy();
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/');
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('[Clerk]'), failure);
  });

  it('shows the email on the password screen and goes back to the email from it', async () => {
    const { user } = await renderSignIn();
    await submitIdentifier(user);
    await passwordHeading();

    expect(screen.getByText(EMAIL)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit identifier' }));

    expect(await startHeading()).toBeInTheDocument();
  });
});

describe('signing in with a username', () => {
  it('asks for an email address or username on an instance with usernames, and signs in with the username', async () => {
    const { user, navigate } = await renderSignIn({
      environment: fapiEnvironment({ attributes: { username: { used_for_first_factor: true } } }),
      signIn: { users: { ada: { password: PASSWORD } } },
    });

    await submitIdentifier(user, 'ada', 'Email address or username');
    await passwordHeading();
    await submitPassword(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });
});

describe('entering a wrong password', () => {
  it('shows why under the password field and keeps the password, the focus and the screen', async () => {
    const { user, navigate } = await renderSignIn();
    await submitIdentifier(user);
    await passwordHeading();

    await user.type(passwordField(), 'wrong-password{Enter}');

    expect(await screen.findByText('Password is incorrect.')).toBeInTheDocument();
    expect(passwordField()).toHaveValue('wrong-password');
    expect(passwordField()).toHaveAttribute('aria-invalid', 'true');
    expect(passwordField()).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Enter your password' })).toBeInTheDocument();
    expect(screen.getByRole('alert').textContent).toBe('');
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('entering an identifier with no account', () => {
  it('shows why under the field and keeps the value', async () => {
    const { user, navigate } = await renderSignIn();

    await submitIdentifier(user, 'grace@example.com');

    expect(await screen.findByText("Couldn't find your account.")).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue('grace@example.com');
    expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveAttribute('aria-invalid', 'true');
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('a sign-in that needs a step with no screen yet', () => {
  it('opens on the password when the sign-in also lists a passkey, which would come first', async () => {
    const { user } = await renderSignIn({
      signIn: { users: { [EMAIL]: { password: PASSWORD, firstFactors: ['password', 'passkey'] } } },
    });

    await submitIdentifier(user);

    expect(await passwordHeading()).toBeInTheDocument();
  });

  it('leaves the password screen as it was, with no message, when the only second factor is a passkey', async () => {
    const { user, navigate, fapi } = await renderSignIn({
      signIn: { users: { [EMAIL]: { password: PASSWORD, secondFactors: ['passkey'] } } },
    });
    await submitIdentifier(user);
    await passwordHeading();

    await submitPassword(user);
    await waitFor(() => expect(fapi.signIn.attempts).toHaveLength(1));

    await waitFor(() => expect(continueButton()).not.toHaveAttribute('aria-busy', 'true'));
    expect(screen.getByRole('heading', { name: 'Enter your password' })).toBeInTheDocument();
    expect(screen.getByRole('alert').textContent).toBe('');
    expect(navigate).not.toHaveBeenCalled();
  });

  it.todo('opens the passkey card when the only second factor is a passkey');

  it.todo('opens the passkey screen when the sign-in lists a passkey');
});

describe('signing in with an email code', () => {
  it('sends a code to the email on arrival, and signs in with it on the sign-in the email started', async () => {
    const { user, navigate, fapi } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } });

    await submitIdentifier(user);

    expect(await emailCodeHeading()).toBeInTheDocument();
    expect(screen.getByText('to continue to Acme')).toBeInTheDocument();
    expect(screen.getByText(EMAIL)).toBeInTheDocument();
    await codeSent();
    expect(fapi.signIn.preparations).toEqual([
      { signInId: 'sia_identifier_1', strategy: 'email_code', identificationId: 'idn_sign_in_email' },
    ]);

    const activation = holdRequests('post', ACTIVATION);
    await enterCode(user);
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    activation.release();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(fapi.signIn.creations).toHaveLength(1);
    expect(fapi.signIn.attempts).toEqual([{ signInId: 'sia_identifier_1', strategy: 'email_code' }]);
  });

  it('opens the email code screen when the sign-in starts on an email code', async () => {
    const { user, fapi } = await renderSignIn({
      environment: fapiEnvironment({ display_config: { preferred_sign_in_strategy: 'otp' } }),
      signIn: { users: { [EMAIL]: { password: PASSWORD, firstFactors: ['password', 'email_code'] } } },
    });

    await submitIdentifier(user);

    expect(await emailCodeHeading()).toBeInTheDocument();
    await codeSent();
    expect(fapi.signIn.preparations.map(({ strategy }) => strategy)).toEqual(['email_code']);
  });

  it('shows a wrong code under the field and keeps the screen', async () => {
    const { user, navigate } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } });
    await submitIdentifier(user);

    await enterCode(user, '111111');

    expect(await screen.findByText('Incorrect code')).toBeInTheDocument();
    expect(codeField()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(screen.getByRole('alert').textContent).toBe('');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows an expired code above the form and keeps the screen', async () => {
    const { user, navigate } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } });
    await submitIdentifier(user);
    const attempt = holdRequests('post', CODE_ATTEMPT, {}, { once: true });

    await enterCode(user);
    await waitFor(() => expect(attempt.requests).toHaveLength(1));
    attempt.fail('verification_expired', 'This verification has expired. You must create a new one.');

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('This verification has expired. You must create a new one.'),
    );
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows a lockout above the form and keeps the screen', async () => {
    const { user, navigate } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } });
    await submitIdentifier(user);
    const attempt = holdRequests('post', CODE_ATTEMPT, {}, { once: true });

    await enterCode(user);
    await waitFor(() => expect(attempt.requests).toHaveLength(1));
    attempt.fail('user_locked', 'Your account is locked.');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Your account is locked.'));
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it.todo(
    'keeps the Resend countdown running when Back from the methods list returns to a code card whose code is out',
  );

  it('keeps Resend locked for 30 seconds, then sends a new code to the same sign-in', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => void vi.useRealTimers());
    const { user, fapi } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } });
    await submitIdentifier(user);

    expect(await codeSent()).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    await user.click(await screen.findByRole('button', { name: 'Resend' }));

    expect(await codeSent()).toBeDisabled();
    expect(fapi.signIn.preparations.map(({ signInId }) => signInId)).toEqual(['sia_identifier_1', 'sia_identifier_1']);
  });

  it('keeps Edit locked and the code field open while the code is being sent', async () => {
    const { user } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } });
    const send = holdRequests('post', CODE_SEND, {}, { once: true });
    await submitIdentifier(user);
    await waitFor(() => expect(send.requests).toHaveLength(1));

    expect(screen.getByRole('button', { name: 'Edit email address' })).toBeDisabled();
    expect(codeField()).toBeEnabled();

    send.release();
    await codeSent();
    expect(screen.getByRole('button', { name: 'Edit email address' })).toBeEnabled();
  });

  it('checks a code typed while the code is being sent once the send returns, keeping Continue pending', async () => {
    const { user, navigate } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } });
    const send = holdRequests('post', CODE_SEND, {}, { once: true });
    await submitIdentifier(user);
    await waitFor(() => expect(send.requests).toHaveLength(1));

    await user.click(codeField());
    await user.keyboard(VERIFICATION_CODE);

    expect(continueButton()).toHaveAttribute('aria-busy', 'true');
    send.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(screen.queryByText(/send a verification code before/)).toBeNull();
  });

  it('shows why the code was not sent, without checking a code typed while it was being sent', async () => {
    const { user } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } });
    const send = holdRequests('post', CODE_SEND, {}, { once: true });
    await submitIdentifier(user);
    await waitFor(() => expect(send.requests).toHaveLength(1));
    const attempt = holdRequests('post', CODE_ATTEMPT);
    await user.click(codeField());
    await user.keyboard(VERIFICATION_CODE);

    send.fail('too_many_requests', 'Too many requests. Please try again in a bit.');

    await waitFor(() => expect(continueButton()).not.toHaveAttribute('aria-busy'));
    expect(screen.getByRole('alert')).toHaveTextContent('Too many requests. Please try again in a bit.');
    expect(attempt.requests).toHaveLength(0);
    attempt.release();
  });

  it('checks the code already sent after a Resend fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => void vi.useRealTimers());
    const { user, navigate } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } });
    await submitIdentifier(user);
    await codeSent();
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    const resend = holdRequests('post', CODE_SEND, {}, { once: true });
    await user.click(await screen.findByRole('button', { name: 'Resend' }));
    await waitFor(() => expect(resend.requests).toHaveLength(1));
    resend.fail('too_many_requests', 'Too many requests. Please try again in a bit.');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Too many requests.'));

    await enterCode(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });

  it('goes back to the email from the code screen', async () => {
    const { user } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } });
    await submitIdentifier(user);
    await codeSent();

    await user.click(screen.getByRole('button', { name: 'Edit email address' }));

    expect(await startHeading()).toBeInTheDocument();
  });

  it('sends a code to the new email when the last code screen is still leaving', async () => {
    const otherEmail = 'grace@example.com';
    const { user, fapi } = await renderSignIn({
      signIn: { users: { ...EMAIL_CODE_USERS, [otherEmail]: { firstFactors: ['email_code'] } } },
    });
    await submitIdentifier(user);
    await codeSent();
    vi.spyOn(Element.prototype, 'getAnimations').mockReturnValue([new Animation()]);

    await user.click(screen.getByRole('button', { name: 'Edit email address' }));
    await startHeading();
    expect(screen.getByRole('heading', { name: 'Check your email', hidden: true })).toBeInTheDocument();
    await submitIdentifier(user, otherEmail);

    expect(await emailCodeHeading()).toBeInTheDocument();
    expect(await screen.findByText(otherEmail)).toBeInTheDocument();
    await waitFor(() =>
      expect(fapi.signIn.preparations.map(({ signInId }) => signInId)).toEqual([
        'sia_identifier_1',
        'sia_identifier_2',
      ]),
    );
  });
});

describe('signing in with an SMS code', () => {
  it('sends a code to the phone on arrival, and signs in with it', async () => {
    const { user, navigate, fapi } = await renderSignIn({
      environment: fapiEnvironment({ attributes: { username: { used_for_first_factor: true } } }),
      signIn: { users: { ada: { firstFactors: ['phone_code'], phoneNumber: '+15555550100' } } },
    });

    await submitIdentifier(user, 'ada', 'Email address or username');

    expect(await screen.findByRole('heading', { name: 'Check your phone' })).toBeInTheDocument();
    expect(screen.getByText('+1 (555) 555-0100')).toBeInTheDocument();
    await enterCode(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(fapi.signIn.preparations).toEqual([
      { signInId: 'sia_identifier_1', strategy: 'phone_code', identificationId: 'idn_sign_in_phone' },
    ]);
    expect(fapi.signIn.attempts).toEqual([{ signInId: 'sia_identifier_1', strategy: 'phone_code' }]);
  });

  it('goes back to the username from the code screen', async () => {
    const { user } = await renderSignIn({
      environment: fapiEnvironment({ attributes: { username: { used_for_first_factor: true } } }),
      signIn: { users: { ada: { firstFactors: ['phone_code'] } } },
    });
    await submitIdentifier(user, 'ada', 'Email address or username');
    await codeSent();

    await user.click(screen.getByRole('button', { name: 'Edit phone number' }));

    expect(await startHeading()).toBeInTheDocument();
  });
});

describe('activating the session', () => {
  async function failActivation(seed?: Parameters<typeof renderSignIn>[0]) {
    const rendered = await renderSignIn(seed);
    await submitIdentifier(rendered.user);
    await passwordHeading();
    const activation = holdRequests('post', ACTIVATION, {}, { once: true });
    await submitPassword(rendered.user);
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    activation.fail('form_param_invalid', ACTIVATION_ERROR);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ACTIVATION_ERROR));
    return rendered;
  }

  it('shows why on the password screen and keeps it when the session cannot be activated', async () => {
    const { navigate } = await failActivation();

    expect(screen.getByRole('heading', { name: 'Enter your password' })).toBeInTheDocument();
    expect(continueButton()).not.toHaveAttribute('aria-busy', 'true');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('activates the same session, without a second attempt, when the user continues again', async () => {
    const { user, navigate, fapi } = await failActivation();
    const retry = holdRequests('post', ACTIVATION);

    await user.click(continueButton());
    await waitFor(() => expect(retry.requests).toHaveLength(1));
    expect(screen.getByRole('alert').textContent).toBe('');
    retry.release();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(fapi.signIn.attempts).toHaveLength(1);
  });

  it('offers no other method on the password screen, so no code goes out for the finished sign-in', async () => {
    const { fapi } = await failActivation({
      signIn: { users: { [EMAIL]: { password: PASSWORD, firstFactors: ['password', 'email_code'] } } },
    });

    expect(screen.queryByRole('button', { name: 'Use another method' })).toBeNull();
    expect(fapi.signIn.preparations).toEqual([]);
    expect(fapi.signIn.creations).toHaveLength(1);
  });

  it('offers no other method and no Resend on the code screen, and activates the same session on a second try', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => void vi.useRealTimers());
    const { user, navigate, fapi } = await renderSignIn({
      environment: fapiEnvironment({ display_config: { preferred_sign_in_strategy: 'otp' } }),
      signIn: { users: { [EMAIL]: { password: PASSWORD, firstFactors: ['password', 'email_code'] } } },
    });
    await submitIdentifier(user);
    await emailCodeHeading();
    const activation = holdRequests('post', ACTIVATION, {}, { once: true });
    await enterCode(user);
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    activation.fail('form_param_invalid', ACTIVATION_ERROR);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ACTIVATION_ERROR));

    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(screen.queryByRole('button', { name: 'Use another method' })).toBeNull();
    expect(screen.getByRole('button', { name: /^Resend/ })).toBeDisabled();
    expect(fapi.signIn.preparations).toHaveLength(1);

    await user.clear(codeField());
    await user.keyboard(VERIFICATION_CODE);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(fapi.signIn.attempts).toHaveLength(1);
    expect(fapi.signIn.creations).toHaveLength(1);
  });
});

describe('the link under the form', () => {
  it('links to sign-up in public mode', async () => {
    visit('/app');
    const { user, navigate } = await renderSignIn({ environment: signUpMode('public') });
    expect(await screen.findByText('Don’t have an account?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(navigate).toHaveBeenLastCalledWith('/sign-up');
  });

  it('carries a relative redirect_url to sign-up as an absolute URL in the hash', async () => {
    visit('/app?redirect_url=%2Ffrom-redirect-url');
    const { user, navigate } = await renderSignIn();

    await user.click(await screen.findByRole('button', { name: 'Sign up' }));

    const redirectUrl = encodeURIComponent(`${window.location.origin}/from-redirect-url`);
    expect(navigate).toHaveBeenLastCalledWith(`/sign-up#/?redirect_url=${redirectUrl}`);
  });

  it('links to the waitlist in waitlist mode', async () => {
    visit('/app');
    const { user, navigate } = await renderSignIn(
      { environment: signUpMode('waitlist') },
      {},
      { waitlistUrl: '/waitlist' },
    );
    expect(await screen.findByText('Want early access?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Join waitlist' }));

    expect(navigate).toHaveBeenLastCalledWith('/waitlist');
  });

  it('shows no link in restricted mode', async () => {
    await renderSignIn({ environment: signUpMode('restricted') });
    await startHeading();

    expect(screen.queryByRole('button', { name: 'Sign up' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Join waitlist' })).toBeNull();
  });
});

describe('where a finished sign-in lands', () => {
  it.each([
    { name: 'the root with nothing set', page: '/app', props: {}, landing: '/' },
    {
      name: 'fallbackRedirectUrl with no redirect_url',
      page: '/app',
      props: { fallbackRedirectUrl: '/after-fallback' },
      landing: '/after-fallback',
    },
    {
      name: 'redirect_url over fallbackRedirectUrl',
      page: '/app?redirect_url=%2Ffrom-redirect-url',
      props: { fallbackRedirectUrl: '/after-fallback' },
      landing: '/from-redirect-url',
    },
    {
      name: 'forceRedirectUrl over redirect_url',
      page: '/app?redirect_url=%2Ffrom-redirect-url',
      props: { forceRedirectUrl: '/after-force' },
      landing: '/after-force',
    },
    {
      name: 'sign_in_force_redirect_url over forceRedirectUrl',
      page: '/app?sign_in_force_redirect_url=%2Ffrom-force-query',
      props: { forceRedirectUrl: '/after-force' },
      landing: '/from-force-query',
    },
  ])('lands on $name', async ({ page, props, landing }) => {
    visit(page);
    const { user, navigate } = await renderSignIn({}, props);

    await submitIdentifier(user);
    await passwordHeading();
    await submitPassword(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(landing));
  });
});

describe('arriving signed in', () => {
  it('leaves for the after-sign-in URL without showing the form in single-session mode, and says why on a development instance', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    onTestFinished(() => info.mockRestore());

    const { navigate } = await renderSignIn(
      {
        environment: fapiEnvironment({
          auth_config: { single_session_mode: true },
          display_config: { instance_environment_type: 'development' },
        }),
        client: fapiClient([sessionOf('sess_existing', 'grace@example.com')]),
      },
      { fallbackRedirectUrl: '/welcome' },
    );

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith(warnings.cannotRenderSignInComponentWhenSessionExists);
    expect(screen.queryByRole('heading', { name: 'Sign in to Acme' })).toBeNull();
  });

  it('leaves for the OAuth consent screen without showing the form when the URL forwards a signed-in visitor', async () => {
    visit('/sign-in?oauth_consent_forward=true&redirect_url=%2Foauth-consent%3Fclient_id%3Dclient_1');

    const { navigate } = await renderSignIn({ client: fapiClient([sessionOf('sess_existing', 'grace@example.com')]) });

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/oauth-consent?client_id=client_1'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading', { name: 'Sign in to Acme' })).toBeNull();
  });

  it('shows the form to a signed-out visitor the URL would forward', async () => {
    visit('/sign-in?oauth_consent_forward=true&redirect_url=%2Foauth-consent%3Fclient_id%3Dclient_1');

    const { navigate } = await renderSignIn();

    expect(await startHeading()).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows the form to add an account in multi-session mode', async () => {
    const { navigate } = await renderSignIn({ client: fapiClient([sessionOf('sess_existing', 'grace@example.com')]) });

    expect(await startHeading()).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('activates the session an email is already signed in to, without asking for its password', async () => {
    const { user, navigate, fapi } = await renderSignIn({ client: fapiClient([sessionOf('sess_ada', EMAIL)]) });
    const activation = holdRequests('post', ACTIVATION);

    await submitIdentifier(user);
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    activation.release();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(activation.requests[0]?.url).toContain('/sessions/sess_ada/touch');
    expect(fapi.signIn.attempts).toEqual([]);
  });
});

describe('switching first-factor methods', () => {
  const ALL_METHODS = {
    [EMAIL]: {
      password: PASSWORD,
      firstFactors: ['password', 'phone_code', 'email_code'] as const,
      phoneNumber: '+15555550100',
    },
  };

  it('switches from password to the list in legacy order, then to an email code, and signs in keeping the code card while activating', async () => {
    const { user, navigate, fapi } = await renderSignIn({ signIn: { users: ALL_METHODS } });
    await submitIdentifier(user);
    await passwordHeading();

    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    expect(await methodsHeading()).toBeInTheDocument();

    const emailOption = screen.getByRole('button', { name: `Email code to ${EMAIL}` });
    const phoneOption = screen.getByRole('button', { name: 'Send SMS code to +1 (555) 555-0100' });
    expect(emailOption.compareDocumentPosition(phoneOption) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in with your password' })).toBeNull();

    await user.click(emailOption);
    expect(await emailCodeHeading()).toBeInTheDocument();
    await codeSent();
    expect(fapi.signIn.preparations).toEqual([
      { signInId: 'sia_identifier_1', strategy: 'email_code', identificationId: 'idn_sign_in_email' },
    ]);

    const activation = holdRequests('post', ACTIVATION);
    await enterCode(user);
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Enter your password' })).toBeNull();

    activation.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(fapi.signIn.attempts).toEqual([{ signInId: 'sia_identifier_1', strategy: 'email_code' }]);
  });

  it('switches from an email code to password and signs in', async () => {
    const { user, navigate, fapi } = await renderSignIn({
      environment: fapiEnvironment({ display_config: { preferred_sign_in_strategy: 'otp' } }),
      signIn: { users: ALL_METHODS },
    });
    await submitIdentifier(user);
    await emailCodeHeading();
    await codeSent();

    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    expect(await methodsHeading()).toBeInTheDocument();

    const phoneOption = screen.getByRole('button', { name: 'Send SMS code to +1 (555) 555-0100' });
    const passwordOption = screen.getByRole('button', { name: 'Sign in with your password' });
    expect(phoneOption.compareDocumentPosition(passwordOption) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await user.click(passwordOption);
    expect(await passwordHeading()).toBeInTheDocument();

    await submitPassword(user);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(fapi.signIn.attempts).toEqual([{ signInId: 'sia_identifier_1', strategy: 'password' }]);
  });

  it('lists password last for a user with Google connected', async () => {
    const { user } = await renderSignIn({
      environment: fapiEnvironment({ display_config: { preferred_sign_in_strategy: 'otp' } }),
      signIn: {
        users: {
          [EMAIL]: { password: PASSWORD, firstFactors: ['password', 'oauth_google', 'phone_code', 'email_code'] },
        },
      },
    });
    await submitIdentifier(user);
    await emailCodeHeading();
    await codeSent();

    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    await methodsHeading();

    const phoneOption = screen.getByRole('button', { name: 'Send SMS code to +1 (555) 555-0100' });
    const passwordOption = screen.getByRole('button', { name: 'Sign in with your password' });
    expect(phoneOption.compareDocumentPosition(passwordOption) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('goes back from the methods list without sending a second code, and clears a wrong code and its error', async () => {
    const { user, fapi } = await renderSignIn({
      environment: fapiEnvironment({ display_config: { preferred_sign_in_strategy: 'otp' } }),
      signIn: { users: ALL_METHODS },
    });
    await submitIdentifier(user);
    await emailCodeHeading();
    await enterCode(user, '111111');
    expect(await screen.findByText('Incorrect code')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    expect(await methodsHeading()).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(await emailCodeHeading()).toBeInTheDocument();
    expect(codeField()).toHaveValue('');
    expect(screen.queryByText('Incorrect code')).toBeNull();
    expect(fapi.signIn.preparations).toHaveLength(1);
  });

  it('sends a new code when switching to a second email address, and sends none when returning to the first', async () => {
    const SECOND_EMAIL = 'ada.work@example.com';
    const { user, fapi } = await renderSignIn({
      environment: fapiEnvironment({ display_config: { preferred_sign_in_strategy: 'otp' } }),
      signIn: {
        users: {
          [EMAIL]: {
            password: PASSWORD,
            firstFactors: ['password', 'email_code'],
            emails: [EMAIL, SECOND_EMAIL],
          },
        },
      },
    });
    await submitIdentifier(user);
    await emailCodeHeading();
    await codeSent();
    expect(fapi.signIn.preparations).toEqual([
      { signInId: 'sia_identifier_1', strategy: 'email_code', identificationId: 'idn_sign_in_email' },
    ]);

    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    await user.click(await screen.findByRole('button', { name: 'Sign in with your password' }));
    await passwordHeading();
    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    await user.click(await screen.findByRole('button', { name: `Email code to ${EMAIL}` }));
    expect(await emailCodeHeading()).toBeInTheDocument();
    expect(fapi.signIn.preparations).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    await user.click(await screen.findByRole('button', { name: `Email code to ${SECOND_EMAIL}` }));
    expect(await emailCodeHeading()).toBeInTheDocument();
    expect(screen.getByText(SECOND_EMAIL)).toBeInTheDocument();
    await waitFor(() => expect(fapi.signIn.preparations).toHaveLength(2));
    expect(fapi.signIn.preparations[1]).toEqual({
      signInId: 'sia_identifier_1',
      strategy: 'email_code',
      identificationId: 'idn_sign_in_email_2',
    });
  });

  it('switches straight to a second email address when a user has no other method', async () => {
    const SECOND_EMAIL = 'ada.work@example.com';
    const { user, navigate, fapi } = await renderSignIn({
      signIn: { users: { [EMAIL]: { firstFactors: ['email_code'], emails: [EMAIL, SECOND_EMAIL] } } },
    });
    await submitIdentifier(user);
    await emailCodeHeading();
    await codeSent();

    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    await methodsHeading();
    expect(screen.queryByRole('button', { name: `Email code to ${EMAIL}` })).toBeNull();
    await user.click(screen.getByRole('button', { name: `Email code to ${SECOND_EMAIL}` }));

    expect(await screen.findByText(SECOND_EMAIL)).toBeInTheDocument();
    await waitFor(() =>
      expect(fapi.signIn.preparations.map(({ identificationId }) => identificationId)).toEqual([
        'idn_sign_in_email',
        'idn_sign_in_email_2',
      ]),
    );

    await enterCode(user, signInCodeFor('idn_sign_in_email_2'));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });

  it('sends a new code to the first email when the user returns to it while a code to the second is being sent', async () => {
    const SECOND_EMAIL = 'ada.work@example.com';
    const { user, navigate } = await renderSignIn({
      signIn: { users: { [EMAIL]: { firstFactors: ['email_code'], emails: [EMAIL, SECOND_EMAIL] } } },
    });
    await submitIdentifier(user);
    await emailCodeHeading();
    await codeSent();

    const secondSend = holdRequests('post', CODE_SEND, {}, { once: true });
    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    await user.click(await screen.findByRole('button', { name: `Email code to ${SECOND_EMAIL}` }));
    await waitFor(() => expect(secondSend.requests).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    await user.click(await screen.findByRole('button', { name: `Email code to ${EMAIL}` }));
    expect(await screen.findByText(EMAIL)).toBeInTheDocument();
    secondSend.release();

    await enterCode(user, signInCodeFor('idn_sign_in_email'));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });

  it('leaves Use another method enabled while a code is being sent, as legacy does', async () => {
    const { user } = await renderSignIn({
      environment: fapiEnvironment({ display_config: { preferred_sign_in_strategy: 'otp' } }),
      signIn: { users: ALL_METHODS },
    });
    const send = holdRequests('post', CODE_SEND, {}, { once: true });
    await submitIdentifier(user);
    await waitFor(() => expect(send.requests).toHaveLength(1));

    expect(screen.getByRole('button', { name: 'Use another method' })).toBeEnabled();

    send.release();
    await codeSent();
  });

  it('opens Get help from the methods list, emails support, and goes back to the list', async () => {
    const navigations = captureNavigations();
    const { user } = await renderSignIn({
      environment: fapiEnvironment({ display_config: { support_email: 'help@acme.test' } }),
      signIn: { users: ALL_METHODS },
    });
    await submitIdentifier(user);
    await passwordHeading();

    await user.click(screen.getByRole('button', { name: 'Use another method' }));
    await methodsHeading();
    await user.click(screen.getByRole('button', { name: 'Get help' }));

    expect(await helpHeading()).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Email support' }));
    await waitFor(() => expect(navigations).toEqual(['mailto:help@acme.test']));

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await methodsHeading()).toBeInTheDocument();
  });

  it('shows Get help in place of Use another method for a password-only user, and goes back to the password card', async () => {
    const { user } = await renderSignIn();
    await submitIdentifier(user);
    await passwordHeading();

    expect(screen.queryByRole('button', { name: 'Use another method' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Get help' }));
    expect(await helpHeading()).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await passwordHeading()).toBeInTheDocument();
  });

  it('shows Get help instead of an empty list when the only other factor is not built yet', async () => {
    const { user } = await renderSignIn({
      signIn: { users: { [EMAIL]: { password: PASSWORD, firstFactors: ['password', 'email_link'] } } },
    });
    await submitIdentifier(user);
    await passwordHeading();

    expect(screen.queryByRole('button', { name: 'Use another method' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Get help' })).toBeInTheDocument();
  });

  it('hides the secondary action on a code card with no other method', async () => {
    const { user } = await renderSignIn({ signIn: { users: EMAIL_CODE_USERS } });
    await submitIdentifier(user);
    await emailCodeHeading();
    await codeSent();

    expect(screen.queryByRole('button', { name: 'Use another method' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Get help' })).toBeNull();
  });

  it('shows the no-methods card when the sign-in has no first factors, with Email support and Back to start', async () => {
    const navigations = captureNavigations();
    const { user } = await renderSignIn({
      environment: fapiEnvironment({ display_config: { support_email: 'help@acme.test' } }),
      signIn: { users: { [EMAIL]: { firstFactors: [] } } },
    });
    await submitIdentifier(user);

    expect(await screen.findByRole('heading', { name: 'Cannot sign in' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Email support' }));
    await waitFor(() => expect(navigations).toEqual(['mailto:help@acme.test']));

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await startHeading()).toBeInTheDocument();
  });
});
