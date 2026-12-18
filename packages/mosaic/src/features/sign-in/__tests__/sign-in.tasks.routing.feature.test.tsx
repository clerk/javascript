import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { fapiClient, fapiEnvironment, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { mfaEnvironment } from '../../user-profile/user-profile-mfa-section/__tests__/mfa-feature-setup';
import type { SignInProps } from '../sign-in.types';
import {
  AUTHENTICATOR_ENABLED,
  CHOOSE_ORGANIZATION_TASK,
  EMAIL,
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

const PATH_ROUTING: SignInProps = { routing: 'path', path: '/sign-in' };
const TASK_PATH = '/sign-in/tasks/choose-organization';
const RESET_TASK_PATH = '/sign-in/tasks/reset-password';
const MFA_TASK_PATH = '/sign-in/tasks/setup-mfa';

const pendingSession = fapiSession({
  id: 'sess_pending',
  user: fapiUser({ id: 'user_pending' }),
  status: 'pending',
  tasks: CHOOSE_ORGANIZATION_TASK,
});

describe('the organization task in path routing', () => {
  it('shows the task at /sign-in/tasks/choose-organization and navigates nowhere', async () => {
    const { navigate } = await signInToTask('/sign-in', PATH_ROUTING);

    expect(await taskHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(TASK_PATH));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the task and its route while the browser leaves after signing out', async () => {
    const { user, navigate } = await signInToTask('/sign-in', PATH_ROUTING);
    await taskHeading();
    holdNavigation(navigate);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expectHeldTask();
    expect(window.location.pathname).toBe(TASK_PATH);
  });

  it('shows start at /sign-in, usable, once signing out has opened it', async () => {
    const { user, navigate } = await signInToTask('/sign-in', PATH_ROUTING, { afterSignOutUrl: '/sign-in' });
    await taskHeading();
    navigate.mockImplementation(to => {
      window.history.pushState(null, '', to);
      return Promise.resolve();
    });

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await startHeading()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in');
  });

  it('shows the task at its route after a provider returns', async () => {
    visit('/sign-in');
    const started = await startWithGoogle(withTasks(CHOOSE_ORGANIZATION_TASK), PATH_ROUTING);

    const { navigate } = await returnFromGoogle(started, PATH_ROUTING);

    expect(await taskHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(TASK_PATH));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('moves from the reset success message to the task route', async () => {
    visit('/sign-in');
    const { user } = await renderSignIn(
      {
        signIn: {
          users: { [EMAIL]: { password: PASSWORD, firstFactors: RESET_BY_EMAIL } },
          sessionTasks: CHOOSE_ORGANIZATION_TASK,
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
  });

  it('leaves the task route alone when the application set its own task URL', async () => {
    visit('/sign-in');
    const { user, navigate } = await renderSignIn(withTasks(CHOOSE_ORGANIZATION_TASK), PATH_ROUTING, {
      taskUrls: { 'choose-organization': '/onboarding/organization' },
    });
    await submitIdentifier(user);
    await passwordHeading();

    await submitPassword(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/onboarding/organization'));
    expect(window.location.pathname).not.toBe(TASK_PATH);
  });
});

describe('arriving with the organization task pending, in path routing', () => {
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

describe('opening the task route signed out, in path routing', () => {
  it('shows start and replaces the route', async () => {
    visit(TASK_PATH);
    const entries = window.history.length;
    await renderSignIn({}, PATH_ROUTING);

    expect(await startHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
    expect(window.history.length).toBe(entries);
  });
});

describe('the password task in path routing', () => {
  it('shows the task at /sign-in/tasks/reset-password and navigates nowhere', async () => {
    const { navigate } = await signInToTask('/sign-in', PATH_ROUTING, undefined, RESET_PASSWORD_TASK);

    expect(await resetTaskHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(RESET_TASK_PATH));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('moves to the organization task route once the new password is saved', async () => {
    const { user } = await signInToTask('/sign-in', PATH_ROUTING, undefined, [
      ...RESET_PASSWORD_TASK,
      ...CHOOSE_ORGANIZATION_TASK,
    ]);

    await resetTaskHeading();
    await setNewPassword(user);

    expect(await taskHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(TASK_PATH));
  });

  it('moves to the password task route once an organization is created', async () => {
    const { user } = await signInToTask('/sign-in', PATH_ROUTING, undefined, [
      ...CHOOSE_ORGANIZATION_TASK,
      ...RESET_PASSWORD_TASK,
    ]);

    await taskHeading();
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Initech');
    await user.click(screen.getByRole('button', { name: 'Create organization' }));

    expect(await resetTaskHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(RESET_TASK_PATH));
  });

  it('keeps the task and its route while the browser leaves after signing out', async () => {
    const { user, navigate } = await signInToTask('/sign-in', PATH_ROUTING, undefined, RESET_PASSWORD_TASK);
    await resetTaskHeading();
    holdNavigation(navigate);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expectHeldTask('Reset your password');
    expect(window.location.pathname).toBe(RESET_TASK_PATH);
  });
});

describe('the two-step verification task in path routing', () => {
  it('shows the task at /sign-in/tasks/setup-mfa and navigates nowhere', async () => {
    const { navigate } = await signInToTask('/sign-in', PATH_ROUTING, undefined, SETUP_MFA_TASK);

    expect(await setupMfaHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(MFA_TASK_PATH));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the backup codes and their route once the session names the organization task, until Continue', async () => {
    const { user, clerk } = await signInToTask('/sign-in', PATH_ROUTING, undefined, [
      ...SETUP_MFA_TASK,
      ...CHOOSE_ORGANIZATION_TASK,
    ]);
    await setupMfaHeading();

    await setUpAuthenticator(user);
    await waitFor(() => expect(clerk.session?.currentTask?.key).toBe('choose-organization'));
    await act(() => Promise.resolve());
    expect(screen.getByRole('heading', { name: AUTHENTICATOR_ENABLED })).toBeInTheDocument();
    expect(window.location.pathname).toBe(MFA_TASK_PATH);

    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await taskHeading()).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe(TASK_PATH));
  });

  it('keeps the backup codes and their route when the browser goes back, until Continue', async () => {
    const { user, navigate } = await signInToTask(
      '/sign-in',
      { ...PATH_ROUTING, fallbackRedirectUrl: '/welcome' },
      undefined,
      SETUP_MFA_TASK,
    );
    await setupMfaHeading();
    await setUpAuthenticator(user);
    await waitFor(() => expect(window.location.pathname).toBe(MFA_TASK_PATH));

    const wentBack = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    act(() => window.history.back());
    await act(() => wentBack);

    await waitFor(() => expect(window.location.pathname).toBe(MFA_TASK_PATH));
    expect(screen.getByRole('heading', { name: AUTHENTICATOR_ENABLED })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
  });

  it('keeps the task and its route while the browser leaves after signing out', async () => {
    const { user, navigate } = await signInToTask('/sign-in', PATH_ROUTING, undefined, SETUP_MFA_TASK);
    await setupMfaHeading();
    holdNavigation(navigate);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expectHeldTask('Set up two-step verification');
    expect(window.location.pathname).toBe(MFA_TASK_PATH);
  });
});

describe('opening the password task from sign-up\u2019s hand-off link, in path routing', () => {
  const passwordTaskSession = fapiSession({
    id: 'sess_reset',
    user: fapiUser({ id: 'user_reset' }),
    status: 'pending',
    tasks: RESET_PASSWORD_TASK,
  });

  it('shows the task and lands on the after-sign-up URL the link carries once the new password is saved', async () => {
    visit('/sign-in#/tasks/reset-password?sign_in_force_redirect_url=%2Fafter-sign-up');
    const { user, navigate } = await renderSignIn(
      { client: fapiClient([passwordTaskSession]) },
      { ...PATH_ROUTING, fallbackRedirectUrl: '/welcome' },
    );

    await resetTaskHeading();
    await waitFor(() => expect(window.location.pathname).toBe(RESET_TASK_PATH));
    await setNewPassword(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/after-sign-up'));
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});

describe('opening the two-step verification task from sign-up’s hand-off link, in path routing', () => {
  const mfaTaskSession = fapiSession({
    id: 'sess_mfa',
    user: fapiUser({ id: 'user_mfa' }),
    status: 'pending',
    tasks: SETUP_MFA_TASK,
  });

  it('shows the task and lands on the after-sign-up URL the link carries once Continue is chosen', async () => {
    visit('/sign-in#/tasks/setup-mfa?sign_in_force_redirect_url=%2Fafter-sign-up');
    const { user, navigate } = await renderSignIn(
      { environment: mfaEnvironment(), client: fapiClient([mfaTaskSession]) },
      { ...PATH_ROUTING, fallbackRedirectUrl: '/welcome' },
    );

    await setupMfaHeading();
    await waitFor(() => expect(window.location.pathname).toBe(MFA_TASK_PATH));
    await setUpAuthenticator(user);
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/after-sign-up'));
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});
