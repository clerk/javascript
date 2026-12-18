import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { holdRequests } from '../../../__tests__/feature/fake-fapi';
import type { FakeSignInOAuthAccount, FakeSignInUser } from '../../../__tests__/feature/fake-fapi/sign-in';
import { fapiClient } from '../../../__tests__/feature/fapi';
import { SignIn } from '../sign-in';
import {
  ACTIVATION,
  cardText,
  continueButton,
  EMAIL,
  emailCodeHeading,
  googleButton,
  helpHeading,
  methodsHeading,
  newPasswordHeading,
  openAfterGoogle,
  openForgotPassword,
  PASSWORD,
  passwordHeading,
  PROVIDER_PAGE,
  renderSignIn,
  RESET_BY_EMAIL,
  returnFromGoogle,
  sessionOf,
  signInWithGoogle,
  socialEnvironment,
  startHeading,
  startWithGoogle,
  submitIdentifier,
  submitPassword,
  totpHeading,
  visit,
} from './sign-in.fixtures';

const SIGN_INS = '/v1/client/sign_ins';
const SIGN_UPS = '/v1/client/sign_ups';
const GENERIC_ERROR = 'Something went wrong. Please try again.';

const returning = (account: FakeSignInOAuthAccount, users = {}) => ({
  signIn: { users: { [EMAIL]: { password: PASSWORD, ...users } }, oauth: { oauth_google: account } },
});

const absolute = (path: string) => `${window.location.origin}${path}`;

const startsOver = (body: URLSearchParams | undefined) =>
  body !== undefined && !body.has('strategy') && !body.has('identifier') && !body.has('transfer');

describe('the social buttons on start', () => {
  it("lists the instance's providers above the form, in ui's order", async () => {
    await renderSignIn({ environment: socialEnvironment() });
    await startHeading();

    const names = screen.getAllByRole('button', { name: /^Continue with / }).map(button => button.textContent);
    expect(names).toEqual(['Acme', 'GitHub', 'Google'].map(name => expect.stringContaining(name)));
    const field = screen.getByRole('textbox', { name: 'Email address' });
    const google = await googleButton();
    expect(google.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('or')).toBeInTheDocument();
  });

  it('shows no buttons and no divider on an instance with no social provider', async () => {
    await renderSignIn();
    await startHeading();

    expect(screen.queryByRole('button', { name: /^Continue with / })).toBeNull();
    expect(screen.queryByText('or')).toBeNull();
  });

  it('starts a sign-in with the provider, the return URL and the after-sign-in URL, then leaves for the provider', async () => {
    visit(`${window.location.pathname}?redirect_url=%2Fdashboard`);

    const { fapi, leave } = await startWithGoogle({}, { fallbackRedirectUrl: '/home' });

    expect(String(leave.mock.calls[0][0])).toBe(PROVIDER_PAGE);
    expect(fapi.signIn.creations).toHaveLength(1);
    expect(fapi.signIn.creations[0].has('identifier')).toBe(false);
    expect(Object.fromEntries(fapi.signIn.creations[0])).toMatchObject({
      strategy: 'oauth_google',
      redirect_url: `${absolute(window.location.pathname)}?redirect_url=${encodeURIComponent(absolute('/dashboard'))}&l.sign-in=sso-callback&sign_in_fallback_redirect_url=${encodeURIComponent(absolute('/home'))}`,
      action_complete_redirect_url: absolute('/dashboard'),
    });
  });

  it('sends the oidcPrompt it was given', async () => {
    const { fapi } = await startWithGoogle({}, { oidcPrompt: 'select_account' });

    expect(fapi.signIn.creations[0].get('oidc_prompt')).toBe('select_account');
  });

  it('holds the clicked button pending and every other control disabled while the redirect starts', async () => {
    const { user, clerk } = await renderSignIn({ environment: socialEnvironment() });
    vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});
    const creation = holdRequests('post', SIGN_INS);

    await user.click(await googleButton());
    await waitFor(() => expect(creation.requests).toHaveLength(1));

    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Continue with GitHub' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveAttribute('aria-disabled', 'true');
    expect(continueButton()).toBeDisabled();
    expect(continueButton()).not.toHaveAttribute('aria-busy', 'true');
    creation.release();
  });

  it('shows why on start and frees the controls when the provider cannot be started', async () => {
    const { user } = await renderSignIn({ environment: socialEnvironment() });
    const creation = holdRequests('post', SIGN_INS);

    await user.click(await googleButton());
    await waitFor(() => expect(creation.requests).toHaveLength(1));
    creation.fail('oauth_provider_unavailable', 'Google is not available right now.');

    expect(await screen.findByText('Google is not available right now.')).toBeInTheDocument();
    expect(await googleButton()).not.toBeDisabled();
    expect(await googleButton()).not.toHaveAttribute('aria-busy', 'true');
    expect(continueButton()).not.toBeDisabled();
  });

  it('shows why on start and frees the controls when Clerk answers with no provider page to leave for', async () => {
    const { user, clerk } = await renderSignIn({
      environment: socialEnvironment(),
      signIn: { oauthStartsWithoutHandOff: true },
    });
    const leave = vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});

    await user.click(await googleButton());

    expect(await screen.findByText(GENERIC_ERROR)).toBeInTheDocument();
    expect(await googleButton()).not.toHaveAttribute('aria-busy', 'true');
    expect(await googleButton()).not.toBeDisabled();
    expect(continueButton()).not.toBeDisabled();
    expect(leave).not.toHaveBeenCalled();
  });

  it("shows the provider's failure in place of the identifier's earlier one", async () => {
    const { user } = await renderSignIn({ environment: socialEnvironment() });
    const identifier = holdRequests('post', SIGN_INS);
    await submitIdentifier(user);
    await waitFor(() => expect(identifier.requests).toHaveLength(1));
    identifier.fail('internal_clerk_error', 'The identifier could not be checked.');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The identifier could not be checked.'));
    const creation = holdRequests('post', SIGN_INS);

    await user.click(await googleButton());
    await waitFor(() => expect(creation.requests).toHaveLength(1));
    creation.fail('oauth_provider_unavailable', 'Google is not available right now.');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Google is not available right now.'));
  });

  it('activates the last active session when Clerk says a session already exists', async () => {
    const { user, navigate, fapi } = await renderSignIn(
      { environment: socialEnvironment(), client: fapiClient([sessionOf('sess_existing', 'grace@example.com')]) },
      { fallbackRedirectUrl: '/home' },
    );
    const creation = holdRequests('post', SIGN_INS);
    const activation = holdRequests('post', ACTIVATION);

    await user.click(await googleButton());
    await waitFor(() => expect(creation.requests).toHaveLength(1));
    creation.fail('session_exists');

    await waitFor(() => expect(activation.requests).toHaveLength(1));
    expect(new URL(activation.requests[0].url).pathname).toContain('sess_existing');
    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    activation.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/home'));
    expect(fapi.signIn.creations).toHaveLength(0);
  });
});

describe('the social buttons on the method list', () => {
  async function openMethods() {
    const rendered = await renderSignIn({
      environment: socialEnvironment(),
      signIn: { users: { [EMAIL]: { firstFactors: ['password', 'email_code'] } } },
    });
    const leave = vi.spyOn(rendered.clerk, '__internal_windowNavigate').mockImplementation(() => {});
    await submitIdentifier(rendered.user);
    await passwordHeading();
    await rendered.user.click(screen.getByRole('button', { name: 'Use another method' }));
    await methodsHeading();
    return { ...rendered, leave };
  }

  it('opens on the providers from a password card with no other method', async () => {
    const { user } = await renderSignIn({
      environment: socialEnvironment(),
      signIn: { users: { [EMAIL]: { password: PASSWORD, firstFactors: ['password'] } } },
    });
    await submitIdentifier(user);
    await passwordHeading();

    await user.click(screen.getByRole('button', { name: 'Use another method' }));

    expect(await methodsHeading()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Continue with Acme/ })).toHaveFocus();
  });

  it('lists the providers above the first-party methods', async () => {
    await openMethods();

    const google = await googleButton();
    const emailCode = screen.getByRole('button', { name: /Email code to/ });
    expect(google.compareDocumentPosition(emailCode) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('starts a new sign-in with the provider and keeps the list up, inert, while the browser leaves', async () => {
    const { user, fapi, leave } = await openMethods();
    const creation = holdRequests('post', SIGN_INS);

    await user.click(await googleButton());
    await waitFor(() => expect(creation.requests).toHaveLength(1));

    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Use another method' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Email code to/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    creation.release();

    await waitFor(() => expect(leave).toHaveBeenCalled());
    expect(String(leave.mock.calls[0][0])).toBe(PROVIDER_PAGE);
    expect(screen.getByRole('heading', { name: 'Use another method' })).toBeInTheDocument();
    expect(fapi.signIn.creations.map(body => body.get('strategy') ?? body.get('identifier'))).toEqual([
      EMAIL,
      'oauth_google',
    ]);
    expect(fapi.signIn.creations[1].has('identifier')).toBe(false);
  });

  it('keeps the list up, inert, however long the browser takes to leave', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => void vi.useRealTimers());
    const { user, leave } = await openMethods();

    await user.click(await googleButton());
    await waitFor(() => expect(leave).toHaveBeenCalled());
    await act(() => vi.advanceTimersByTimeAsync(10_000));

    expect(screen.getByRole('heading', { name: 'Use another method' })).toBeInTheDocument();
    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: /Email code to/ })).toBeDisabled();
  });

  it('shows start, usable, when the browser restores the page on the way back from the provider', async () => {
    const { user, leave } = await openMethods();
    await user.click(await googleButton());
    await waitFor(() => expect(leave).toHaveBeenCalled());

    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });

    expect(await startHeading()).toBeInTheDocument();
    expect(await googleButton()).toBeEnabled();
    expect(await googleButton()).not.toHaveAttribute('aria-busy', 'true');
  });
});

describe('a user whose first factors the card does not draw yet', () => {
  it.each<[string, FakeSignInUser['firstFactors']]>([
    ['Google alone', ['oauth_google']],
    ['an email link alone', ['email_link']],
  ])('opens on the providers for %s, and Back returns to start', async (_name, firstFactors) => {
    const { user } = await renderSignIn({
      environment: socialEnvironment(),
      signIn: { users: { [EMAIL]: { firstFactors } } },
    });
    await submitIdentifier(user);

    expect(await methodsHeading()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Continue with Acme/ })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await startHeading()).toBeInTheDocument();
  });

  it('returns from Get help to the providers', async () => {
    const { user } = await renderSignIn({
      environment: socialEnvironment(),
      signIn: { users: { [EMAIL]: { firstFactors: ['oauth_google'] } } },
    });
    await submitIdentifier(user);
    await methodsHeading();

    await user.click(screen.getByRole('button', { name: 'Get help' }));
    await helpHeading();
    await user.click(screen.getByRole('button', { name: 'Back' }));

    expect(await methodsHeading()).toBeInTheDocument();
  });

  it('leaves for the provider from the list', async () => {
    const { user, clerk } = await renderSignIn({
      environment: socialEnvironment(),
      signIn: { users: { [EMAIL]: { firstFactors: ['oauth_google'] } } },
    });
    const leave = vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});
    await submitIdentifier(user);
    await methodsHeading();

    await user.click(await googleButton());

    await waitFor(() => expect(leave).toHaveBeenCalled());
    expect(screen.getByRole('heading', { name: 'Use another method' })).toBeInTheDocument();
    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
  });

  it('shows Cannot sign in on an instance with no provider to offer', async () => {
    const { user } = await renderSignIn({ signIn: { users: { [EMAIL]: { firstFactors: ['email_link'] } } } });
    await submitIdentifier(user);

    expect(await screen.findByRole('heading', { name: 'Cannot sign in' })).toBeInTheDocument();
  });

  it('opens on the email code when an email link comes first', async () => {
    const { user } = await renderSignIn({
      environment: socialEnvironment(),
      signIn: { users: { [EMAIL]: { firstFactors: ['email_link', 'email_code'] } } },
    });
    await submitIdentifier(user);

    expect(await emailCodeHeading()).toBeInTheDocument();
  });
});

describe('the social buttons on the lists for a password the user cannot use', () => {
  const PROVIDERS = ['Acme', 'GitHub', 'Google'].map(name => expect.stringContaining(name));

  async function passwordCard(seeded: FakeSignInUser) {
    const rendered = await renderSignIn({
      environment: socialEnvironment(),
      signIn: { users: { [EMAIL]: { password: PASSWORD, firstFactors: RESET_BY_EMAIL, ...seeded } } },
    });
    await submitIdentifier(rendered.user);
    await passwordHeading();
    return rendered;
  }

  it('lists the providers under the reset and above the other methods on the forgot-password list', async () => {
    const { user } = await passwordCard({});

    await openForgotPassword(user);

    expect(cardText('Forgot Password?')).toEqual([
      'Reset your password',
      'Or, sign in with another method',
      ...PROVIDERS,
      'Email code to ada@example.com',
      'Back',
      'Get help',
    ]);
  });

  it('keeps the divider on the forgot-password list when the providers are all that is under the reset', async () => {
    const { user } = await passwordCard({ firstFactors: ['password', 'reset_password_email_code'] });

    await openForgotPassword(user);

    expect(cardText('Forgot Password?')).toEqual([
      'Reset your password',
      'Or, sign in with another method',
      ...PROVIDERS,
      'Back',
      'Get help',
    ]);
  });

  it('lists the providers under the reset and above the other methods for a password found in a breach', async () => {
    const { user } = await passwordCard({ passwordRejection: 'pwned' });

    await submitPassword(user);
    await screen.findByRole('heading', { name: 'Password compromised' });

    expect(cardText('Password compromised')).toEqual([
      'Reset your password',
      'Or, sign in with another method',
      ...PROVIDERS,
      'Email code to ada@example.com',
      'Get help',
    ]);
  });

  it('lists the providers above the other methods, with no reset, for a password marked compromised', async () => {
    const { user } = await passwordCard({ passwordRejection: 'compromised' });

    await submitPassword(user);
    await screen.findByRole('heading', { name: 'Password compromised' });

    expect(cardText('Password compromised')).toEqual([...PROVIDERS, 'Email code to ada@example.com', 'Get help']);
  });

  it('starts a new sign-in with the provider from the forgot-password list, with the reset inert', async () => {
    const { user, clerk } = await passwordCard({});
    vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});
    await openForgotPassword(user);
    const creation = holdRequests('post', SIGN_INS);

    await user.click(await googleButton());
    await waitFor(() => expect(creation.requests).toHaveLength(1));

    expect(new URLSearchParams(await creation.requests[0].text()).get('strategy')).toBe('oauth_google');
    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Reset your password' })).toBeDisabled();
    creation.release();
  });
});

describe('coming back from the provider', () => {
  it('holds start with Google pending, not a loading card, then activates the session and lands on the after-sign-in URL', async () => {
    const started = await startWithGoogle(returning({ identifier: EMAIL }), { fallbackRedirectUrl: '/home' });
    const activation = holdRequests('post', ACTIVATION);

    const { navigate } = await returnFromGoogle(started, { fallbackRedirectUrl: '/home' });

    await waitFor(() => expect(activation.requests).toHaveLength(1));
    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Sign in to Acme' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
    activation.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/home'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(activation.requests).toHaveLength(1);
  });

  it('lands on the second factor when the account has one', async () => {
    const { fapi } = await signInWithGoogle(returning({ identifier: EMAIL }, { secondFactors: ['totp'] }));

    expect(await totpHeading()).toBeInTheDocument();
    expect(fapi.signIn.creations).toHaveLength(1);
  });

  it('lands on the new password form when the account needs a new password', async () => {
    const { fapi } = await signInWithGoogle(returning({ identifier: EMAIL }, { requiresNewPassword: true }));

    expect(await newPasswordHeading()).toBeInTheDocument();
    expect(fapi.signIn.creations).toHaveLength(1);
  });

  it('lands on the first factor when the sign-in still needs one', async () => {
    await signInWithGoogle(returning({ identifier: EMAIL, needsFirstFactor: true }));

    expect(await passwordHeading()).toBeInTheDocument();
    expect(screen.getByText(EMAIL)).toBeInTheDocument();
  });

  it('activates the session the provider says this browser is already signed in to', async () => {
    const { navigate } = await signInWithGoogle(
      {
        ...returning({ signedInSession: 'sess_existing' }),
        client: fapiClient([sessionOf('sess_existing', 'grace@example.com')]),
      },
      { fallbackRedirectUrl: '/home' },
    );

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/home'));
  });

  it('shows start with why when the session cannot be activated', async () => {
    const started = await startWithGoogle(returning({ identifier: EMAIL }));
    const activation = holdRequests('post', ACTIVATION);

    const { navigate } = await returnFromGoogle(started);
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    activation.fail('session_touch_failed', 'The session could not be activated.');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The session could not be activated.'));
    expect(await googleButton()).not.toHaveAttribute('aria-busy');
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('a return the provider or Clerk refused', () => {
  it.each([
    {
      name: 'a locked account',
      code: 'user_locked',
      message: 'Your account is locked. Try again in 30 minutes.',
      shown: 'Your account is locked. Try again in 30 minutes.',
    },
    {
      name: "access the user denied, in the catalog's words",
      code: 'oauth_access_denied',
      message: 'access_denied',
      shown: 'You did not grant access to your account.',
    },
    {
      name: 'sign-ups being restricted',
      code: 'sign_up_mode_restricted',
      message: 'Sign ups are currently restricted.',
      shown: 'Sign ups are currently restricted.',
    },
    {
      name: 'a banned user',
      code: 'user_banned',
      message: 'This account has been banned.',
      shown: 'This account has been banned.',
    },
    {
      name: 'an error ui does not list, as the generic error',
      code: 'oauth_token_exchange_error',
      message: 'The token could not be exchanged.',
      shown: GENERIC_ERROR,
    },
  ])('shows $name on start and starts the sign-in over', async ({ code, message, shown }) => {
    const { fapi, navigate } = await signInWithGoogle(returning({ error: { code, message } }));

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(shown));
    expect(fapi.signIn.creations).toHaveLength(2);
    expect(startsOver(fapi.signIn.creations[1])).toBe(true);
    expect(fapi.client.sign_in?.first_factor_verification).toBeNull();
    expect(await googleButton()).not.toBeDisabled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("keeps the provider's error when starting the sign-in over fails", async () => {
    const started = await startWithGoogle(
      returning({ error: { code: 'user_banned', message: 'This account has been banned.' } }),
    );
    const reset = holdRequests('post', SIGN_INS);

    await returnFromGoogle(started);
    await waitFor(() => expect(reset.requests).toHaveLength(1));
    reset.fail('internal_clerk_error', 'The sign-in could not be started over.');

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This account has been banned.'));
  });

  it('shows a refusal an earlier return left when start opens without the return, and starts the sign-in over', async () => {
    const started = await startWithGoogle(
      returning({ error: { code: 'user_banned', message: 'This account has been banned.' } }),
    );

    const { fapi } = await openAfterGoogle(started, '/');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This account has been banned.'));
    expect(startsOver(fapi.signIn.creations[1])).toBe(true);
  });

  it('clears the error when the user starts again', async () => {
    const { user } = await signInWithGoogle(
      returning({ error: { code: 'user_banned', message: 'This account has been banned.' } }),
    );
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This account has been banned.'));

    await submitIdentifier(user);

    expect(await passwordHeading()).toBeInTheDocument();
  });
});

describe('a return with an account Clerk does not have', () => {
  const NEW_USER = { newUser: { emailAddress: 'new@example.com' } };

  it('transfers it to a sign-up with the unsafe metadata, and lands a finished one on the after-sign-up URL', async () => {
    const props = {
      signUpFallbackRedirectUrl: '/welcome',
      fallbackRedirectUrl: '/home',
      unsafeMetadata: { plan: 'pro' },
    };
    const started = await startWithGoogle(returning(NEW_USER), props);
    const transfer = holdRequests('post', SIGN_UPS);

    const { navigate, fapi } = await returnFromGoogle(started, props);

    await waitFor(() => expect(transfer.requests).toHaveLength(1));
    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Sign in to Acme' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
    transfer.release();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(fapi.signIn.transfers).toHaveLength(1);
    expect(fapi.signIn.transfers[0].get('transfer')).toBe('true');
    expect(JSON.parse(fapi.signIn.transfers[0].get('unsafe_metadata') ?? '{}')).toEqual({ plan: 'pro' });
    expect(fapi.client.sessions).toHaveLength(1);
  });

  it("leaves for the sign-up URL's continue step when the sign-up needs more", async () => {
    const { navigate, fapi } = await signInWithGoogle(
      returning({ newUser: { emailAddress: 'new@example.com', missingFields: ['username'] } }),
      { signUpUrl: '/register' },
    );

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    const handOff = new URL(navigate.mock.calls[0][0], window.location.origin);
    expect(handOff.pathname).toBe('/register');
    expect(handOff.hash.split('?')[0]).toBe('#/continue');
    expect(fapi.signIn.transfers).toHaveLength(1);
  });

  it('keeps start with Google pending until the browser has left for the sign-up URL', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => void vi.useRealTimers());
    const { navigate } = await signInWithGoogle(
      returning({ newUser: { emailAddress: 'new@example.com', missingFields: ['username'] } }),
      { signUpUrl: '/register' },
    );
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));

    await act(() => vi.advanceTimersByTimeAsync(10_000));

    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Sign in to Acme' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
  });

  it('returns to start with why and transfers nothing when the sign-in is not transferable', async () => {
    const { navigate, fapi } = await signInWithGoogle(returning(NEW_USER), { transferable: false });

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Account not found. Please sign up or try signing in to a different account.',
      ),
    );
    expect(fapi.signIn.transfers).toHaveLength(0);
    expect(startsOver(fapi.signIn.creations[1])).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('transfers nothing when start opens without the return, and lets the user sign in', async () => {
    const started = await startWithGoogle(returning(NEW_USER));

    const { fapi, navigate, user } = await openAfterGoogle(started, '/');
    await submitIdentifier(user);

    expect(await passwordHeading()).toBeInTheDocument();
    expect(fapi.signIn.transfers).toHaveLength(0);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows start with why and starts the sign-in over when the transfer is refused', async () => {
    const started = await startWithGoogle(returning(NEW_USER));
    const transfer = holdRequests('post', SIGN_UPS);

    const { fapi } = await returnFromGoogle(started);
    await waitFor(() => expect(transfer.requests).toHaveLength(1));
    transfer.fail('sign_up_mode_restricted', 'Sign ups are currently restricted.');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Sign ups are currently restricted.'));
    expect(await googleButton()).not.toHaveAttribute('aria-busy');
    expect(startsOver(fapi.signIn.creations[1])).toBe(true);
  });
});

describe('a return when sign-in mounts after Clerk has loaded', () => {
  it('settles the return the link lands, without a second request', async () => {
    const started = await startWithGoogle(returning({ identifier: EMAIL }, { secondFactors: ['totp'] }));
    const view = await returnFromGoogle(started, {}, undefined, <div />);

    view.rerender(<SignIn />);

    expect(await totpHeading()).toBeInTheDocument();
    expect(view.fapi.signIn.creations).toHaveLength(1);
  });

  it.each([
    ['its session activates', returning({ identifier: EMAIL }), ACTIVATION],
    ['an account Clerk does not have transfers', returning({ newUser: { emailAddress: 'new@example.com' } }), SIGN_UPS],
  ])('holds start with Google pending, not a loading card, while %s', async (_name, seed, request) => {
    const started = await startWithGoogle(seed);
    const view = await returnFromGoogle(started, {}, undefined, <div />);
    const held = holdRequests('post', request);

    view.rerender(<SignIn />);

    await waitFor(() => expect(held.requests).toHaveLength(1));
    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Sign in to Acme' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
    held.release();
  });

  it('transfers an account Clerk does not have, as a return that mounts with Clerk does', async () => {
    const started = await startWithGoogle(returning({ newUser: { emailAddress: 'new@example.com' } }), {
      signUpFallbackRedirectUrl: '/welcome',
    });
    const view = await returnFromGoogle(started, {}, undefined, <div />);

    view.rerender(<SignIn signUpFallbackRedirectUrl='/welcome' />);

    await waitFor(() => expect(view.navigate).toHaveBeenCalledWith('/welcome'));
    expect(view.fapi.signIn.transfers).toHaveLength(1);
    expect(view.fapi.signIn.creations).toHaveLength(1);
  });
});
