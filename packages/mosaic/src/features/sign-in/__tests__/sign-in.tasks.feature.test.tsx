import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { tick } from '../../../__tests__/async';
import {
  demandReverificationOnce,
  holdRequests,
  serveFapi,
  VERIFICATION_CODE,
} from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnvironment,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { holdBeforeSetActive, renderWithClerk } from '../../../__tests__/feature/render';
import { SignIn } from '../sign-in';
import {
  AUTHENTICATOR_ENABLED,
  CHOOSE_ORGANIZATION_TASK,
  continueButton,
  EMAIL,
  googleButton,
  holdNavigation,
  PASSWORD,
  passwordHeading,
  renderSignIn,
  RESET_BY_EMAIL,
  RESET_PASSWORD_TASK,
  RESET_SUCCESS,
  resetTaskHeading,
  resetToNewPassword,
  returnFromGoogle,
  setNewPassword,
  SETUP_MFA_TASK,
  setUpAuthenticator,
  setupMfaHeading,
  signInToTask,
  socialEnvironment,
  startHeading,
  startWithGoogle,
  submitIdentifier,
  submitNewPassword,
  submitPassword,
  taskHeading,
  visit,
  waitOutResetSuccess,
  withTasks,
} from './sign-in.fixtures';

function expectHeldTask(heading = 'Create organization') {
  expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
}

async function createOrganization(user: Awaited<ReturnType<typeof renderSignIn>>['user']) {
  await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Initech');
  await user.click(screen.getByRole('button', { name: 'Create organization' }));
}

const pendingSession = fapiSession({
  id: 'sess_pending',
  user: fapiUser({ id: 'user_pending' }),
  status: 'pending',
  tasks: CHOOSE_ORGANIZATION_TASK,
});

describe('finishing a sign-in whose session has the organization task', () => {
  it('shows the task in the card and navigates nowhere', async () => {
    const { navigate } = await signInToTask('/sign-in');

    expect(await taskHeading()).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('lands on the after-sign-in URL once an organization is created', async () => {
    const { user, navigate } = await signInToTask('/sign-in', { fallbackRedirectUrl: '/welcome' });

    await taskHeading();
    await createOrganization(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('keeps the create screen up, pending, while the browser leaves after an organization is created', async () => {
    const { user, navigate } = await signInToTask('/sign-in', { fallbackRedirectUrl: '/welcome' });
    await taskHeading();
    holdNavigation(navigate);

    await createOrganization(user);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    await act(() => Promise.resolve());

    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Initech');
    expect(screen.getByRole('button', { name: 'Create organization' })).toHaveAttribute('aria-busy', 'true');
  });

  it('lets go of the create screen when the next page fails to open', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { clerk, user, navigate } = await signInToTask('/sign-in', { fallbackRedirectUrl: '/welcome' });
    await taskHeading();
    navigate.mockRejectedValue(new Error('Navigation failed'));

    await createOrganization(user);

    await waitFor(() => expect(clerk.session?.status).toBe('active'));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Create organization' })).toBeNull());
  });

  it('keeps the chooser up, pending, while the browser leaves after an organization is chosen', async () => {
    visit('/sign-in');
    const acme = fapiOrganization({ id: 'org_acme', name: 'Acme', slug: 'acme' });
    const { user, navigate } = await renderSignIn(
      { ...withTasks(CHOOSE_ORGANIZATION_TASK), memberships: [fapiMembership(acme)] },
      { fallbackRedirectUrl: '/welcome' },
    );
    await submitIdentifier(user);
    await passwordHeading();
    await submitPassword(user);
    const acmeRow = await screen.findByRole('button', { name: /Acme/ });
    holdNavigation(navigate);

    await user.click(acmeRow);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    await act(() => Promise.resolve());

    expect(screen.getByRole('button', { name: /Acme/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the task up, pending, while signing out, after the sign-out settles, until the page changes', async () => {
    const { user, navigate } = await signInToTask('/sign-in');
    await taskHeading();
    const signOut = holdRequests('post', '/v1/client/sessions');
    holdNavigation(navigate);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(signOut.requests).toHaveLength(1));
    expectHeldTask();
    signOut.release();
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expectHeldTask();
  });

  it('keeps the task up, pending, after the sign-out navigation settles on the same page', async () => {
    const { user, navigate, clerk } = await signInToTask('/sign-in');
    await taskHeading();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await waitFor(() => expect(clerk.session).toBeNull());

    expectHeldTask();
  });

  it('shows start, usable, once signed out when the sign-out lands on this page', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, { afterSignOutUrl: '/sign-in' });
    await taskHeading();
    const signOut = holdRequests('post', '/v1/client/sessions');

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(signOut.requests).toHaveLength(1));
    expectHeldTask();
    signOut.release();

    expect(await startHeading()).toBeInTheDocument();
    expect(navigate).toHaveBeenCalledTimes(1);
    await submitIdentifier(user);
    expect(await passwordHeading()).toBeInTheDocument();
  });

  it('leaves for a provider from start after signing out on this page', async () => {
    visit('/sign-in');
    const { user, clerk } = await renderSignIn(
      { environment: socialEnvironment(), ...withTasks(CHOOSE_ORGANIZATION_TASK) },
      {},
      { afterSignOutUrl: '/sign-in' },
    );
    await submitIdentifier(user);
    await passwordHeading();
    await submitPassword(user);
    await taskHeading();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await startHeading();

    const leave = vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});

    await user.click(await googleButton());

    await waitFor(() => expect(leave).toHaveBeenCalled());
    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
  });

  it('shows start, usable, once the page has changed after signing out', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, { afterSignOutUrl: '/' });
    await taskHeading();
    navigate.mockImplementation(to => {
      window.history.pushState(null, '', to);
      return Promise.resolve();
    });

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await startHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    expect(screen.getByRole('textbox', { name: 'Email address' })).not.toHaveAttribute('aria-disabled', 'true');
    expect(continueButton()).not.toBeDisabled();
  });

  it('lands on redirect_url once an organization is created', async () => {
    const { user, navigate } = await signInToTask('/sign-in?redirect_url=%2Fdashboard', {
      fallbackRedirectUrl: '/welcome',
    });

    await taskHeading();
    await createOrganization(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
  });

  it('shows the task in the card after a provider returns', async () => {
    visit('/sign-in');
    const started = await startWithGoogle(withTasks(CHOOSE_ORGANIZATION_TASK));

    const { navigate } = await returnFromGoogle(started);

    expect(await taskHeading()).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('holds the password card, pending, until the task loads after a password sign-in', async () => {
    visit('/sign-in');
    const { user } = await renderSignIn(withTasks(CHOOSE_ORGANIZATION_TASK));
    await submitIdentifier(user);
    await passwordHeading();
    const memberships = holdRequests('get', '/v1/me/organization_memberships');

    await submitPassword(user);
    await waitFor(() => expect(memberships.requests.length).toBeGreaterThan(0));

    expect(screen.getByRole('heading', { name: 'Enter your password' })).toBeInTheDocument();
    expect(continueButton()).toHaveAttribute('aria-busy', 'true');
    memberships.release();
    expect(await taskHeading()).toBeInTheDocument();
  });

  it('holds start with Google pending until the task loads after a return FAPI already completed', async () => {
    visit('/sign-in');
    const seed = withTasks(CHOOSE_ORGANIZATION_TASK);
    const started = await startWithGoogle({
      signIn: { ...seed.signIn, oauth: { oauth_google: { identifier: EMAIL, completesBeforeReturn: true } } },
    });
    const memberships = holdRequests('get', '/v1/me/organization_memberships');

    await returnFromGoogle(started);
    await waitFor(() => expect(memberships.requests.length).toBeGreaterThan(0));

    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Sign in to Acme' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
    memberships.release();
    expect(await taskHeading()).toBeInTheDocument();
  });

  it('shows the task after the reset success message', async () => {
    visit('/sign-in');
    const { user, navigate } = await renderSignIn({
      signIn: {
        users: { [EMAIL]: { password: PASSWORD, firstFactors: RESET_BY_EMAIL } },
        sessionTasks: CHOOSE_ORGANIZATION_TASK,
      },
    });
    await submitIdentifier(user);
    await passwordHeading();
    await resetToNewPassword(user);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });

    await submitNewPassword(user);
    expect(await screen.findByText(RESET_SUCCESS)).toBeInTheDocument();
    await waitOutResetSuccess();

    expect(await taskHeading()).toBeInTheDocument();
    expect(screen.queryByText(RESET_SUCCESS)).toBeNull();
    expect(navigate).not.toHaveBeenCalled();

    holdNavigation(navigate);
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expectHeldTask();
    expect(screen.queryByText(RESET_SUCCESS)).toBeNull();
  });

  it('shows start, not the reset success message, after signing out of the task on this page', async () => {
    visit('/sign-in');
    const { user } = await renderSignIn(
      {
        signIn: {
          users: { [EMAIL]: { password: PASSWORD, firstFactors: RESET_BY_EMAIL } },
          sessionTasks: CHOOSE_ORGANIZATION_TASK,
        },
      },
      {},
      { afterSignOutUrl: '/sign-in' },
    );
    await submitIdentifier(user);
    await passwordHeading();
    await resetToNewPassword(user);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    await submitNewPassword(user);
    await screen.findByText(RESET_SUCCESS);
    await waitOutResetSuccess();
    await taskHeading();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await startHeading()).toBeInTheDocument();
    expect(screen.queryByText(RESET_SUCCESS)).toBeNull();
  });

  it('goes to the task URL the application set, without showing the task', async () => {
    visit('/sign-in');
    const { user, navigate } = await renderSignIn(
      withTasks(CHOOSE_ORGANIZATION_TASK),
      {},
      {
        taskUrls: { 'choose-organization': '/onboarding/organization' },
      },
    );
    await submitIdentifier(user);
    await passwordHeading();

    await submitPassword(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/onboarding/organization'));
    expect(screen.queryByRole('heading')).toBeNull();
  });
});

describe('arriving with the organization task pending', () => {
  it.each([
    { mode: 'multi-session', singleSession: false },
    { mode: 'single-session', singleSession: true },
  ])('shows the task in $mode mode', async ({ singleSession }) => {
    visit('/sign-in');
    const { navigate } = await renderSignIn({
      environment: fapiEnvironment({ auth_config: { single_session_mode: singleSession } }),
      client: fapiClient([pendingSession]),
    });

    expect(await taskHeading()).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows the list loading, not an empty card, until the organizations load', async () => {
    visit('/sign-in');
    serveFapi({ client: fapiClient([pendingSession]) });
    const memberships = holdRequests('get', '/v1/me/organization_memberships');
    await renderWithClerk(<SignIn />);

    await waitFor(() => expect(memberships.requests).toHaveLength(1));
    expect(screen.getByText('Loading organizations…')).toBeInTheDocument();
    memberships.release();
    expect(await taskHeading()).toBeInTheDocument();
  });
});

describe('finishing a sign-in whose session has the password task', () => {
  it('shows the task in the card and navigates nowhere', async () => {
    const { navigate } = await signInToTask('/sign-in', {}, undefined, RESET_PASSWORD_TASK);

    expect(await resetTaskHeading()).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('lands on the after-sign-in URL once the new password is saved', async () => {
    const { user, navigate, container } = await signInToTask(
      '/sign-in',
      { fallbackRedirectUrl: '/welcome' },
      undefined,
      RESET_PASSWORD_TASK,
    );

    await resetTaskHeading();
    await setNewPassword(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(navigate).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('goes on to the organization task in the card once the new password is saved', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, undefined, [
      ...RESET_PASSWORD_TASK,
      ...CHOOSE_ORGANIZATION_TASK,
    ]);

    await resetTaskHeading();
    await setNewPassword(user);

    expect(await taskHeading()).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('goes on to the password task in the card once an organization is created', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, undefined, [
      ...CHOOSE_ORGANIZATION_TASK,
      ...RESET_PASSWORD_TASK,
    ]);

    await taskHeading();
    await createOrganization(user);

    expect(await resetTaskHeading()).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the task up, pending, while signing out, after the sign-out settles, until the page changes', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, undefined, RESET_PASSWORD_TASK);
    await resetTaskHeading();
    const signOut = holdRequests('post', '/v1/client/sessions');
    holdNavigation(navigate);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(signOut.requests).toHaveLength(1));
    expectHeldTask('Reset your password');
    signOut.release();
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expectHeldTask('Reset your password');
  });

  it('keeps the task up, pending, after the sign-out navigation settles on the same page', async () => {
    const { user, navigate, clerk } = await signInToTask('/sign-in', {}, undefined, RESET_PASSWORD_TASK);
    await resetTaskHeading();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await waitFor(() => expect(clerk.session).toBeNull());

    expectHeldTask('Reset your password');
  });

  it('shows start, usable, once the page has changed after signing out', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, { afterSignOutUrl: '/' }, RESET_PASSWORD_TASK);
    await resetTaskHeading();
    navigate.mockImplementation(to => {
      window.history.pushState(null, '', to);
      return Promise.resolve();
    });

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await startHeading()).toBeInTheDocument();
    expect(continueButton()).not.toBeDisabled();
  });

  it('shows start, usable, once signed out when the sign-out lands on this page', async () => {
    const { user } = await signInToTask('/sign-in', {}, { afterSignOutUrl: '/sign-in' }, RESET_PASSWORD_TASK);
    await resetTaskHeading();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await startHeading()).toBeInTheDocument();
    expect(continueButton()).not.toBeDisabled();
  });

  it('finishes the password task after the organization task, and leaves', async () => {
    const { user, navigate, container } = await signInToTask(
      '/sign-in',
      { fallbackRedirectUrl: '/welcome' },
      undefined,
      [...CHOOSE_ORGANIZATION_TASK, ...RESET_PASSWORD_TASK],
    );
    await taskHeading();
    await createOrganization(user);
    await resetTaskHeading();

    await setNewPassword(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('keeps the task and its error when the session cannot continue, and a retry only activates', async () => {
    const { user, navigate, fapi } = await signInToTask(
      '/sign-in',
      { fallbackRedirectUrl: '/welcome' },
      undefined,
      RESET_PASSWORD_TASK,
    );
    await resetTaskHeading();
    const activation = holdRequests('post', '/v1/client/sessions/:id/touch', {}, { once: true });

    await setNewPassword(user);
    await waitFor(() => expect(activation.requests).toHaveLength(1));
    activation.fail('unexpected_failure', 'Session could not be activated.');

    expect(await screen.findByText('Session could not be activated.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).not.toHaveAttribute('aria-disabled', 'true');
    expect(navigate).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(fapi.passwordUpdates).toHaveLength(1);
  });

  it('keeps the task with an error when the next page fails to open, and a retry only navigates', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { user, navigate, fapi } = await signInToTask(
      '/sign-in',
      { fallbackRedirectUrl: '/welcome' },
      undefined,
      RESET_PASSWORD_TASK,
    );
    await resetTaskHeading();
    navigate.mockRejectedValueOnce(new Error('Navigation failed'));

    await setNewPassword(user);

    expect(await screen.findByText('Something went wrong. Please try again.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    await waitFor(() => expect(navigate.mock.calls).toEqual([['/welcome'], ['/welcome']]));
    expect(fapi.passwordUpdates).toHaveLength(1);
  });

  it('starts over with empty passwords when another session with the task becomes active', async () => {
    visit('/sign-in');
    const session = (id: string) =>
      fapiSession({ id, user: fapiUser({ id: `user_${id}` }), status: 'pending', tasks: RESET_PASSWORD_TASK });
    const { user, clerk } = await renderSignIn({ client: fapiClient([session('sess_a'), session('sess_b')]) });
    await resetTaskHeading();
    const active = clerk.session?.id;
    await user.type(await screen.findByLabelText('New password'), 'typed-for-the-first');

    await act(() => clerk.setActive({ session: active === 'sess_a' ? 'sess_b' : 'sess_a' }));

    await waitFor(() => expect(clerk.session?.id).not.toBe(active));
    expect(await screen.findByLabelText('New password')).toHaveValue('');
  });

  // Sign-up's hand-off link, `#/tasks/reset-password?sign_in_force_redirect_url=…`, opens the task, but only path
  // routing reads its redirect today. MEDR-0013 moves Clerk's parameters out of the hash in every routing mode.
  it.todo('lands on the after-sign-up URL that sign-up\u2019s hand-off link carries');
});

describe('finishing a sign-in whose session has the two-step verification task', () => {
  const continueToApp = () => screen.getByRole('button', { name: 'Continue' });

  it('shows the task in the card and navigates nowhere', async () => {
    const { navigate } = await signInToTask('/sign-in', {}, undefined, SETUP_MFA_TASK);

    expect(await setupMfaHeading()).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the backup codes up once the session is active, until Continue', async () => {
    const { user, navigate, clerk } = await signInToTask('/sign-in', {}, undefined, SETUP_MFA_TASK);

    await setupMfaHeading();
    await setUpAuthenticator(user);
    await waitFor(() => expect(clerk.session?.status).toBe('active'));
    await act(() => Promise.resolve());

    expect(screen.getByRole('heading', { name: AUTHENTICATOR_ENABLED })).toBeInTheDocument();
    expect(continueToApp()).not.toHaveAttribute('aria-busy', 'true');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('lands on the after-sign-in URL once Continue is chosen after the backup codes', async () => {
    const { user, navigate } = await signInToTask(
      '/sign-in',
      { fallbackRedirectUrl: '/welcome' },
      undefined,
      SETUP_MFA_TASK,
    );

    await setupMfaHeading();
    await setUpAuthenticator(user);
    await user.click(continueToApp());

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('keeps the backup codes up, Continue pending, while the browser leaves', async () => {
    const { user, navigate } = await signInToTask(
      '/sign-in',
      { fallbackRedirectUrl: '/welcome' },
      undefined,
      SETUP_MFA_TASK,
    );
    await setupMfaHeading();
    await setUpAuthenticator(user);
    holdNavigation(navigate);

    await user.click(continueToApp());
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    await act(() => Promise.resolve());

    expect(screen.getByRole('heading', { name: AUTHENTICATOR_ENABLED })).toBeInTheDocument();
    expect(continueToApp()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the backup codes up with the error when Continue fails, and continues on a retry', async () => {
    const { user, navigate } = await signInToTask(
      '/sign-in',
      { fallbackRedirectUrl: '/welcome' },
      undefined,
      SETUP_MFA_TASK,
    );
    await setupMfaHeading();
    await setUpAuthenticator(user);
    const touch = holdRequests('post', '/v1/client/sessions/:id/touch', {}, { once: true });

    await user.click(continueToApp());
    await waitFor(() => expect(touch.requests).toHaveLength(1));
    touch.fail('session_touch_failed', 'Something went wrong.');

    expect(await screen.findByText('Something went wrong.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: AUTHENTICATOR_ENABLED })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
    await user.click(continueToApp());
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
  });

  it('keeps the backup codes up with an error when the next page fails to open, and continues on a retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { user, navigate } = await signInToTask(
      '/sign-in',
      { fallbackRedirectUrl: '/welcome' },
      undefined,
      SETUP_MFA_TASK,
    );
    await setupMfaHeading();
    await setUpAuthenticator(user);
    navigate.mockRejectedValueOnce(new Error('Navigation failed'));

    await user.click(continueToApp());

    expect(await screen.findByText('Something went wrong. Please try again.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: AUTHENTICATOR_ENABLED })).toBeInTheDocument();
    await user.click(continueToApp());
    await waitFor(() => expect(navigate.mock.calls).toEqual([['/welcome'], ['/welcome']]));
  });

  it('keeps the backup codes up, pending, while signing out from them', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, undefined, SETUP_MFA_TASK);
    await setupMfaHeading();
    await setUpAuthenticator(user);
    holdNavigation(navigate);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expectHeldTask(AUTHENTICATOR_ENABLED);
    expect(continueToApp()).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the task up through the reverification prompt and shows the backup codes after it', async () => {
    visit('/sign-in');
    const { user } = await renderSignIn({
      ...withTasks(SETUP_MFA_TASK),
      verification: { secrets: { password: PASSWORD } },
    });
    await submitIdentifier(user);
    await passwordHeading();
    await submitPassword(user);
    await setupMfaHeading();
    demandReverificationOnce('/v1/me/phone_numbers/:id');

    await user.click(await screen.findByRole('button', { name: /SMS code/ }));
    await user.type(await screen.findByRole('textbox', { name: 'Phone' }), '5555550123');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(await screen.findByRole('textbox', { name: 'Verification code' }), VERIFICATION_CODE);
    await user.type(await screen.findByLabelText('Password'), `${PASSWORD}{Enter}`);

    expect(await screen.findByRole('heading', { name: 'SMS code verification enabled' })).toBeInTheDocument();
  });

  it('shows start, usable, once signed out of the backup codes when the sign-out lands on this page', async () => {
    const { user } = await signInToTask('/sign-in', {}, { afterSignOutUrl: '/sign-in' }, SETUP_MFA_TASK);
    await setupMfaHeading();
    await setUpAuthenticator(user);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await startHeading()).toBeInTheDocument();
    expect(continueButton()).not.toBeDisabled();
  });

  it('signs out from the reverification prompt, keeping the card up until the page changes', async () => {
    visit('/sign-in');
    const { user, navigate, fapi } = await renderSignIn({
      ...withTasks(SETUP_MFA_TASK),
      verification: { secrets: { password: PASSWORD } },
    });
    await submitIdentifier(user);
    await passwordHeading();
    await submitPassword(user);
    await setupMfaHeading();
    demandReverificationOnce('/v1/me/phone_numbers/:id');
    holdNavigation(navigate);
    await user.click(await screen.findByRole('button', { name: /SMS code/ }));
    await user.type(await screen.findByRole('textbox', { name: 'Phone' }), '5555550123');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(await screen.findByRole('textbox', { name: 'Verification code' }), VERIFICATION_CODE);
    await screen.findByLabelText('Password');

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expect(fapi.client.sessions).toEqual([]);
    expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Verification code' })).toBeInTheDocument();
  });

  it('closes the verification prompt as soon as Sign out is chosen', async () => {
    visit('/sign-in');
    const { user, navigate } = await renderSignIn({
      ...withTasks(SETUP_MFA_TASK),
      verification: { secrets: { password: PASSWORD } },
    });
    await submitIdentifier(user);
    await passwordHeading();
    await submitPassword(user);
    await setupMfaHeading();
    demandReverificationOnce('/v1/me/totp');
    await user.click(await screen.findByRole('button', { name: /Authenticator app/ }));
    await screen.findByLabelText('Password');
    const removal = holdRequests('post', '/v1/client/sessions');
    const beforeSetActive = holdBeforeSetActive();
    holdNavigation(navigate);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(screen.queryByLabelText('Password')).toBeNull());
    beforeSetActive.release();
    await waitFor(() => expect(removal.requests).toHaveLength(1));

    expect(screen.queryByLabelText('Password')).toBeNull();
    expectHeldTask('Set up two-step verification');
    removal.release();
    await waitFor(() => expect(navigate).toHaveBeenCalled());
  });

  it('keeps the backup codes up while signing out when the session already names the next task', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, undefined, [
      ...SETUP_MFA_TASK,
      ...CHOOSE_ORGANIZATION_TASK,
    ]);
    await setupMfaHeading();
    await setUpAuthenticator(user);
    const beforeSetActive = holdBeforeSetActive();
    holdNavigation(navigate);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(continueToApp()).toHaveAttribute('aria-disabled', 'true'));
    await act(tick);

    expectHeldTask(AUTHENTICATOR_ENABLED);
    beforeSetActive.release();
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expectHeldTask(AUTHENTICATOR_ENABLED);
  });

  it('keeps Sign out disabled while the verification is checked and the verified action runs', async () => {
    visit('/sign-in');
    const { user, fapi } = await renderSignIn({
      ...withTasks(SETUP_MFA_TASK),
      verification: { secrets: { password: PASSWORD } },
    });
    await submitIdentifier(user);
    await passwordHeading();
    await submitPassword(user);
    await setupMfaHeading();
    demandReverificationOnce('/v1/me/phone_numbers/:id');
    await user.click(await screen.findByRole('button', { name: /SMS code/ }));
    await user.type(await screen.findByRole('textbox', { name: 'Phone' }), '5555550123');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(await screen.findByRole('textbox', { name: 'Verification code' }), VERIFICATION_CODE);
    const password = await screen.findByLabelText('Password');
    const attempt = holdRequests('post', '/v1/client/sessions/:id/verify/attempt_first_factor');
    const retry = holdRequests('post', '/v1/me/phone_numbers/:id');
    const signOut = screen.getByRole('button', { name: 'Sign out' });
    expect(signOut).not.toHaveAttribute('aria-disabled', 'true');

    await user.type(password, `${PASSWORD}{Enter}`);
    await waitFor(() => expect(attempt.requests).toHaveLength(1));
    expect(signOut).toHaveAttribute('aria-disabled', 'true');
    attempt.release();

    await waitFor(() => expect(retry.requests).toHaveLength(1));
    expect(signOut).toHaveAttribute('aria-disabled', 'true');
    await user.click(signOut);
    retry.release();

    expect(await screen.findByRole('heading', { name: 'SMS code verification enabled' })).toBeInTheDocument();
    expect(fapi.client.sessions).toHaveLength(1);
  });

  it('goes on to the organization task in the card once Continue is chosen', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, undefined, [
      ...SETUP_MFA_TASK,
      ...CHOOSE_ORGANIZATION_TASK,
    ]);

    await setupMfaHeading();
    await setUpAuthenticator(user);
    await user.click(continueToApp());

    expect(await taskHeading()).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the backup codes up, Continue pending, until the organization task loads', async () => {
    const { user, clerk } = await signInToTask('/sign-in', {}, undefined, [
      ...SETUP_MFA_TASK,
      ...CHOOSE_ORGANIZATION_TASK,
    ]);
    await setupMfaHeading();
    const memberships = holdRequests('get', '/v1/me/organization_memberships');
    await setUpAuthenticator(user);
    await waitFor(() => expect(memberships.requests.length).toBeGreaterThan(0));
    const touch = holdRequests('post', '/v1/client/sessions/:id/touch');

    await user.click(continueToApp());
    await waitFor(() => expect(touch.requests).toHaveLength(1));
    touch.release();
    await waitFor(() => expect(clerk.__internal_setActiveInProgress).toBeFalsy());
    await act(tick);

    expect(screen.getByRole('heading', { name: AUTHENTICATOR_ENABLED })).toBeInTheDocument();
    expect(continueToApp()).toHaveAttribute('aria-busy', 'true');
    memberships.release();
    expect(await taskHeading()).toBeInTheDocument();
  });

  it('shows the backup codes again for a second sign-in after signing out of the next task', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, { afterSignOutUrl: '/' }, [
      ...SETUP_MFA_TASK,
      ...CHOOSE_ORGANIZATION_TASK,
    ]);
    navigate.mockImplementation(to => {
      window.history.pushState(null, '', to);
      return Promise.resolve();
    });
    await setupMfaHeading();
    await setUpAuthenticator(user);
    await user.click(continueToApp());
    await taskHeading();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await startHeading();

    await submitIdentifier(user);
    await passwordHeading();
    await submitPassword(user);
    await user.click(await screen.findByRole('button', { name: /SMS code/ }));
    await user.type(await screen.findByRole('textbox', { name: 'Phone' }), '5555550123');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(await screen.findByRole('textbox', { name: 'Verification code' }), VERIFICATION_CODE);

    expect(await screen.findByRole('heading', { name: 'SMS code verification enabled' })).toBeInTheDocument();
  });

  it('goes on to two-step verification in the card once an organization is created', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, undefined, [
      ...CHOOSE_ORGANIZATION_TASK,
      ...SETUP_MFA_TASK,
    ]);

    await taskHeading();
    await createOrganization(user);

    expect(await setupMfaHeading()).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the task up, pending, while signing out, after the sign-out settles, until the page changes', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, undefined, SETUP_MFA_TASK);
    await setupMfaHeading();
    const signOut = holdRequests('post', '/v1/client/sessions');
    holdNavigation(navigate);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(signOut.requests).toHaveLength(1));
    expectHeldTask('Set up two-step verification');
    signOut.release();
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expectHeldTask('Set up two-step verification');
  });

  it('keeps the task up, pending, after the sign-out navigation settles on the same page', async () => {
    const { user, navigate, clerk } = await signInToTask('/sign-in', {}, undefined, SETUP_MFA_TASK);
    await setupMfaHeading();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await waitFor(() => expect(clerk.session).toBeNull());

    expectHeldTask('Set up two-step verification');
  });

  it('shows start, usable, once the page has changed after signing out', async () => {
    const { user, navigate } = await signInToTask('/sign-in', {}, { afterSignOutUrl: '/' }, SETUP_MFA_TASK);
    await setupMfaHeading();
    navigate.mockImplementation(to => {
      window.history.pushState(null, '', to);
      return Promise.resolve();
    });

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await startHeading()).toBeInTheDocument();
    expect(continueButton()).not.toBeDisabled();
  });
});
