import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { holdRequests } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnvironment,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import type { SignInProps } from '../sign-in';
import {
  continueButton,
  EMAIL,
  googleButton,
  PASSWORD,
  passwordHeading,
  renderSignIn,
  RESET_BY_EMAIL,
  RESET_SUCCESS,
  resetToNewPassword,
  returnFromGoogle,
  startHeading,
  startWithGoogle,
  submitIdentifier,
  submitNewPassword,
  submitPassword,
  visit,
  waitOutResetSuccess,
} from './sign-in.fixtures';

const PATH_ROUTING: SignInProps = { routing: 'path', path: '/sign-in' };
const TASK_PATH = '/sign-in/tasks/choose-organization';
const chooseOrganization = [{ key: 'choose-organization' as const }];

const withTasks = (sessionTasks: Array<{ key: 'choose-organization' | 'setup-mfa' }>) => ({
  signIn: { users: { [EMAIL]: { password: PASSWORD } }, oauth: { oauth_google: { identifier: EMAIL } }, sessionTasks },
});

const taskHeading = () => screen.findByRole('heading', { name: 'Create organization' });

// A host router can settle its navigation before the next page renders, so `navigate` never settles here and the page
// changes only where a test pushes the URL.
function holdNavigation(navigate: Awaited<ReturnType<typeof renderSignIn>>['navigate']) {
  navigate.mockImplementation(() => new Promise(() => {}));
}

function expectHeldTask(heading = 'Create organization') {
  expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
  expect(window.location.pathname).toBe(TASK_PATH);
}

async function createOrganization(user: Awaited<ReturnType<typeof renderSignIn>>['user']) {
  await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Initech');
  await user.click(screen.getByRole('button', { name: 'Create organization' }));
}

async function signInWithPassword(page: string, props: SignInProps = {}, options?: Parameters<typeof renderSignIn>[2]) {
  visit(page);
  const rendered = await renderSignIn(withTasks(chooseOrganization), { ...PATH_ROUTING, ...props }, options);
  await submitIdentifier(rendered.user);
  await passwordHeading();
  await submitPassword(rendered.user);
  return rendered;
}

const pendingSession = fapiSession({
  id: 'sess_pending',
  user: fapiUser({ id: 'user_pending' }),
  status: 'pending',
  tasks: chooseOrganization,
});

describe('finishing a sign-in whose session has the organization task', () => {
  it('shows the task in the card at /sign-in/tasks/choose-organization and navigates nowhere', async () => {
    const { navigate } = await signInWithPassword('/sign-in');

    expect(await taskHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(TASK_PATH));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('lands on the after-sign-in URL once an organization is created', async () => {
    const { user, navigate } = await signInWithPassword('/sign-in', { fallbackRedirectUrl: '/welcome' });

    await taskHeading();
    await createOrganization(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('keeps the create screen up, pending, while the browser leaves after an organization is created', async () => {
    const { user, navigate } = await signInWithPassword('/sign-in', { fallbackRedirectUrl: '/welcome' });
    await taskHeading();
    holdNavigation(navigate);

    await createOrganization(user);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    await act(() => Promise.resolve());

    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Initech');
    expect(screen.getByRole('button', { name: 'Create organization' })).toHaveAttribute('aria-busy', 'true');
    expect(window.location.pathname).toBe(TASK_PATH);
  });

  it('keeps the chooser up, pending, while the browser leaves after an organization is chosen', async () => {
    visit('/sign-in');
    const acme = fapiOrganization({ id: 'org_acme', name: 'Acme', slug: 'acme' });
    const { user, navigate } = await renderSignIn(
      { ...withTasks(chooseOrganization), memberships: [fapiMembership(acme)] },
      { ...PATH_ROUTING, fallbackRedirectUrl: '/welcome' },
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
    expect(window.location.pathname).toBe(TASK_PATH);
  });

  it('keeps the task up, pending, while signing out, after the sign-out settles, until the page changes', async () => {
    const { user, navigate } = await signInWithPassword('/sign-in');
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
    const { user, clerk } = await signInWithPassword('/sign-in');
    await taskHeading();
    const signOut = vi.spyOn(clerk, 'signOut');

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await act(() => signOut.mock.results[0]?.value);

    expectHeldTask();
  });

  it('shows start, usable, once the page has changed after signing out', async () => {
    const { user, navigate } = await signInWithPassword('/sign-in', {}, { afterSignOutUrl: '/sign-in' });
    await taskHeading();
    navigate.mockImplementation(to => {
      window.history.pushState(null, '', to);
      return Promise.resolve();
    });

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await startHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in');
    expect(screen.getByRole('textbox', { name: 'Email address' })).not.toHaveAttribute('aria-disabled', 'true');
    expect(continueButton()).not.toBeDisabled();
  });

  it('lands on redirect_url once an organization is created', async () => {
    const { user, navigate } = await signInWithPassword('/sign-in?redirect_url=%2Fdashboard', {
      fallbackRedirectUrl: '/welcome',
    });

    await taskHeading();
    await createOrganization(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
  });

  it('shows the task in the card after a provider returns', async () => {
    visit('/sign-in');
    const started = await startWithGoogle(withTasks(chooseOrganization), PATH_ROUTING);

    const { navigate } = await returnFromGoogle(started, PATH_ROUTING);

    expect(await taskHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(TASK_PATH));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('holds the password card, pending, until the task loads after a password sign-in', async () => {
    visit('/sign-in');
    const { user } = await renderSignIn(withTasks(chooseOrganization), PATH_ROUTING);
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
    const seed = withTasks(chooseOrganization);
    const started = await startWithGoogle(
      { signIn: { ...seed.signIn, oauth: { oauth_google: { identifier: EMAIL, completesBeforeReturn: true } } } },
      PATH_ROUTING,
    );
    const memberships = holdRequests('get', '/v1/me/organization_memberships');

    await returnFromGoogle(started, PATH_ROUTING);
    await waitFor(() => expect(memberships.requests.length).toBeGreaterThan(0));

    expect(await googleButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Sign in to Acme' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading…' })).toBeNull();
    memberships.release();
    expect(await taskHeading()).toBeInTheDocument();
  });

  it('shows the task after the reset success message', async () => {
    visit('/sign-in');
    const { user, navigate } = await renderSignIn(
      {
        signIn: {
          users: { [EMAIL]: { password: PASSWORD, firstFactors: RESET_BY_EMAIL } },
          sessionTasks: chooseOrganization,
        },
      },
      PATH_ROUTING,
    );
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
    await waitFor(() => expect(window.location.pathname).toBe(TASK_PATH));
    expect(screen.queryByText(RESET_SUCCESS)).toBeNull();
    expect(navigate).not.toHaveBeenCalled();

    holdNavigation(navigate);
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expectHeldTask();
    expect(screen.queryByText(RESET_SUCCESS)).toBeNull();
  });

  it('goes to the task URL the application set, without showing the task', async () => {
    visit('/sign-in');
    const { user, navigate, clerk } = await renderSignIn(withTasks(chooseOrganization), PATH_ROUTING, {
      taskUrls: { 'choose-organization': '/onboarding/organization' },
    });
    await submitIdentifier(user);
    await passwordHeading();
    const setActive = vi.spyOn(clerk, 'setActive');

    await submitPassword(user);
    await waitFor(() => expect(setActive).toHaveBeenCalled());
    await act(() => setActive.mock.results[0]?.value);

    expect(navigate).toHaveBeenCalledWith('/onboarding/organization');
    expect(screen.queryByRole('heading')).toBeNull();
    expect(window.location.pathname).not.toBe(TASK_PATH);
  });

  it('hands a setup-mfa task to its route, as before', async () => {
    visit('/sign-in');
    const { user, navigate } = await renderSignIn(withTasks([{ key: 'setup-mfa' }]), PATH_ROUTING);
    await submitIdentifier(user);
    await passwordHeading();
    await submitPassword(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/sign-in#/tasks/setup-mfa'));
    expect(screen.queryByRole('heading', { name: 'Create organization' })).toBeNull();
  });
});

describe('arriving with the organization task pending', () => {
  it.each([
    { mode: 'multi-session', singleSession: false, page: '/sign-in' },
    { mode: 'single-session', singleSession: true, page: '/sign-in' },
    { mode: 'multi-session', singleSession: false, page: '/sign-in/factor-one' },
    { mode: 'multi-session', singleSession: false, page: '/sign-in/tasks/setup-mfa' },
  ])('shows the task from $page in $mode mode and replaces the route', async ({ singleSession, page }) => {
    visit(page);
    const entries = window.history.length;
    const { navigate } = await renderSignIn(
      {
        environment: fapiEnvironment({ auth_config: { single_session_mode: singleSession } }),
        client: fapiClient([pendingSession]),
      },
      PATH_ROUTING,
    );

    expect(await taskHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(TASK_PATH));
    expect(window.history.length).toBe(entries);
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('opening the task route signed out', () => {
  it('shows start and replaces the route', async () => {
    visit(TASK_PATH);
    const entries = window.history.length;
    await renderSignIn({}, PATH_ROUTING);

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
    expect(window.history.length).toBe(entries);
  });
});
