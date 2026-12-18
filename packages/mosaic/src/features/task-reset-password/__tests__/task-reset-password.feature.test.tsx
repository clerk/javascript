import { DEBOUNCE_MS } from '@clerk/shared/internal/clerk-js/constants';
import type { SessionJSON, UserJSON } from '@clerk/shared/types';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { deferred } from '../../../__tests__/async';
import {
  demandReverificationOnce,
  type FakeFapiSeed,
  fapiUrl,
  holdRequests,
  serveFapi,
  worker,
} from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEmailAddress,
  fapiEnvironment,
  fapiPhoneNumber,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { holdBeforeSetActive, renderWithClerk } from '../../../__tests__/feature/render';
import { TaskResetPassword } from '../task-reset-password';

type TaskKey = 'reset-password' | 'setup-mfa' | 'choose-organization';

const alice = fapiUser({
  id: 'user_1',
  email_addresses: [fapiEmailAddress({ id: 'email_1', email_address: 'alice@example.com' })],
  password_enabled: true,
});

function pendingSession(user: UserJSON = alice, tasks: { key: TaskKey }[] = [{ key: 'reset-password' }]) {
  return fapiSession({ id: 'sess_1', user, status: 'pending', tasks });
}

async function renderTask({
  sessions = [pendingSession()],
  ...seed
}: Omit<FakeFapiSeed, 'client'> & { sessions?: SessionJSON[] } = {}) {
  const fapi = serveFapi({ ...seed, client: fapiClient(sessions) });
  const rendered = await renderWithClerk(<TaskResetPassword redirectUrlComplete='/dashboard' />);
  return { fapi, ...rendered };
}

async function fillPasswords(password = 'new-password-123', confirmation = password) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('New password'), password);
  await user.type(screen.getByLabelText('Confirm password'), confirmation);
  return user;
}

describe('TaskResetPassword', () => {
  describe('availability', () => {
    it('leaves for redirectUrlComplete without asking for a password when the session has no reset-password task', async () => {
      const { navigate } = await renderTask({ sessions: [fapiSession({ id: 'sess_1', user: alice })] });

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(screen.queryByLabelText('New password')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    });

    it('leaves for redirectUrlComplete when the current task is a different one', async () => {
      const { navigate } = await renderTask({
        sessions: [pendingSession(alice, [{ key: 'setup-mfa' }, { key: 'reset-password' }])],
      });

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(screen.queryByLabelText('New password')).toBeNull();
    });

    it('leaves for the after-sign-in URL when no redirectUrlComplete is given', async () => {
      serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user: alice })]) });
      const { navigate } = await renderWithClerk(<TaskResetPassword />, { signInFallbackRedirectUrl: '/home' });

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/home'));
      expect(screen.queryByLabelText('New password')).toBeNull();
    });

    it('tells the developer why it left on a development instance', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { navigate } = await renderTask({
        sessions: [fapiSession({ id: 'sess_1', user: alice })],
        environment: fapiEnvironment({ display_config: { instance_environment_type: 'development' } }),
      });

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('<TaskResetPassword /> cannot render'));
    });

    it('leaves without a console message on a production instance', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user: alice })]) });
      const destinationNoTestHasWarnedAbout = '/account';
      const { navigate } = await renderWithClerk(
        <TaskResetPassword redirectUrlComplete={destinationNoTestHasWarnedAbout} />,
      );

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(destinationNoTestHasWarnedAbout));
      expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('<TaskResetPassword />'));
    });

    it('sends a visitor with no session to sign in', async () => {
      const { navigate } = await renderTask({ sessions: [] });

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/sign-in')));
      expect(screen.queryByLabelText('New password')).toBeNull();
    });
  });

  describe('resetting the password', () => {
    it('asks for a new password, its confirmation, and whether to sign out of other devices', async () => {
      await renderTask();

      expect(await screen.findByRole('heading', { name: 'Reset your password' })).toBeVisible();
      expect(screen.getByText('Your account requires a new password before you can continue')).toBeVisible();
      expect(screen.getByLabelText('New password')).toBeVisible();
      expect(screen.getByLabelText('Confirm password')).toBeVisible();
      expect(screen.getByRole('checkbox', { name: 'Sign out of all other devices' })).toBeChecked();
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeVisible();
    });

    it('sends the new password, signs out other devices, and continues to redirectUrlComplete', async () => {
      const { fapi, navigate } = await renderTask();
      const user = await fillPasswords();

      await user.click(screen.getByRole('button', { name: 'Reset password' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(fapi.passwordUpdates).toHaveLength(1);
      expect(fapi.passwordUpdates[0]?.get('new_password')).toBe('new-password-123');
      expect(fapi.passwordUpdates[0]?.get('sign_out_of_other_sessions')).toBe('true');
      expect(fapi.passwordUpdates[0]?.has('current_password')).toBe(false);
      expect(fapi.client.sessions[0]?.status).toBe('active');
    });

    it.each([
      { destination: 'redirectUrlComplete', tasks: [], status: 'active', url: '/dashboard' },
      {
        destination: 'the next task',
        tasks: [{ key: 'setup-mfa' as const }],
        status: 'pending',
        url: '/tasks/setup-mfa',
      },
    ])(
      'activates the session and retries only the navigation when $destination fails to open',
      async ({ tasks, status, url }) => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const { clerk, fapi, navigate } = await renderTask({
          sessions: [pendingSession(alice, [{ key: 'reset-password' }, ...tasks])],
        });
        navigate.mockRejectedValueOnce(new Error('Navigation failed'));
        const user = await fillPasswords();

        await user.click(screen.getByRole('button', { name: 'Reset password' }));

        expect(await screen.findByText('Something went wrong. Please try again.')).toBeVisible();
        expect(clerk.session?.status).toBe(status);

        await user.click(screen.getByRole('button', { name: 'Reset password' }));
        await waitFor(() => expect(navigate).toHaveBeenCalledTimes(2));
        expect(navigate).toHaveBeenLastCalledWith(expect.stringContaining(url));
        expect(fapi.passwordUpdates).toHaveLength(1);
      },
    );

    it('keeps other devices signed in when the user unchecks the box', async () => {
      const { fapi, navigate } = await renderTask();
      const user = await fillPasswords();

      await user.click(screen.getByRole('checkbox', { name: 'Sign out of all other devices' }));
      await user.click(screen.getByRole('button', { name: 'Reset password' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(fapi.passwordUpdates[0]?.get('sign_out_of_other_sessions')).toBe('false');
    });

    it('goes on to the next task when one remains', async () => {
      const { navigate } = await renderTask({
        sessions: [pendingSession(alice, [{ key: 'reset-password' }, { key: 'setup-mfa' }])],
      });
      const user = await fillPasswords();

      await user.click(screen.getByRole('button', { name: 'Reset password' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/tasks/setup-mfa')));
      expect(navigate).not.toHaveBeenCalledWith('/dashboard');
    });

    it('shows the application logo above the form', async () => {
      await renderTask({
        environment: fapiEnvironment({
          display_config: { logo_image_url: 'https://img.clerk.com/acme-logo.png', home_url: 'https://acme.com' },
        }),
      });

      await screen.findByRole('heading', { name: 'Reset your password' });
      expect(screen.getByRole('img', { name: 'Acme' })).toBeVisible();
      expect(screen.getByRole('link', { name: 'Acme' })).toHaveAttribute('href', 'https://acme.com');
    });

    it('stays busy until the reset finishes and sends it once', async () => {
      const { navigate } = await renderTask();
      const user = await fillPasswords();
      const update = holdRequests('post', '/v1/me/change_password');

      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await waitFor(() => expect(update.requests).toHaveLength(1));
      expect(screen.getByRole('button', { name: 'Reset password' })).toHaveAttribute('aria-busy', 'true');
      expect(screen.getByLabelText('New password')).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
      await user.keyboard('{Enter}');
      expect(update.requests).toHaveLength(1);

      update.release();
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
    });

    it('keeps the card on screen while the navigation to redirectUrlComplete is in flight', async () => {
      const { fapi, navigate } = await renderTask();
      navigate.mockImplementationOnce(() => new Promise<void>(() => {}));
      const user = await fillPasswords();

      await user.click(screen.getByRole('button', { name: 'Reset password' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(fapi.passwordUpdates).toHaveLength(1);
      expect(screen.queryByRole('heading', { name: 'Reset your password' })).not.toBeNull();
      expect(screen.getByRole('button', { name: 'Reset password' })).toHaveAttribute('aria-busy', 'true');
    });

    it('navigates to redirectUrlComplete once', async () => {
      const { clerk, navigate } = await renderTask();
      const navigation = deferred<void>();
      navigate.mockImplementationOnce(() => navigation.promise);
      const user = await fillPasswords();

      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(clerk.session).toBeUndefined();
      navigation.resolve();
      await waitFor(() => expect(clerk.session?.id).toBe('sess_1'));

      expect(navigate.mock.calls).toEqual([['/dashboard']]);
    });

    it('asks the user to verify before resetting when Clerk requires it', async () => {
      const { fapi, navigate } = await renderTask({
        environment: fapiEnvironment({ auth_config: { reverification: true } }),
        verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
      });
      demandReverificationOnce('/v1/me/change_password');
      const user = await fillPasswords();

      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await user.type(await screen.findByPlaceholderText('Enter your password'), 'hunter2{Enter}');

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(fapi.passwordUpdates).toHaveLength(1);
    });

    it('stays on the busy verify step from a successful verification until the navigation ends', async () => {
      const { navigate } = await renderTask({
        environment: fapiEnvironment({ auth_config: { reverification: true } }),
        verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
      });
      demandReverificationOnce('/v1/me/change_password');
      navigate.mockImplementationOnce(() => new Promise<void>(() => {}));
      const user = await fillPasswords();

      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      const verify = await screen.findByPlaceholderText('Enter your password');
      const retry = holdRequests('post', '/v1/me/change_password');
      await user.type(verify, 'hunter2{Enter}');

      await waitFor(() => expect(retry.requests).toHaveLength(1));
      expect(screen.queryByRole('heading', { name: 'Reset your password' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Continue' })).toHaveAttribute('aria-busy', 'true');

      retry.release();
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(screen.queryByRole('heading', { name: 'Reset your password' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Continue' })).toHaveAttribute('aria-busy', 'true');
    });

    it('keeps the reset button busy after the reset succeeds while the navigation finishes', async () => {
      const { navigate } = await renderTask();
      const navigation = deferred<void>();
      navigate.mockImplementationOnce(() => navigation.promise);
      const user = await fillPasswords();

      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      navigation.resolve();
      await navigation.promise;

      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Reset password' })).toHaveAttribute('aria-busy', 'true'),
      );
      expect(screen.getByLabelText('New password')).toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('when the reset fails', () => {
    it('shows an error Clerk returns for the whole request above the form and keeps the draft', async () => {
      const { navigate } = await renderTask();
      const user = await fillPasswords();
      const update = holdRequests('post', '/v1/me/change_password');

      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await waitFor(() => expect(update.requests).toHaveLength(1));
      update.fail('unexpected_failure', 'Your password could not be reset right now.');

      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent('Your password could not be reset right now.'),
      );
      expect(screen.getByLabelText('New password')).toHaveValue('new-password-123');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('returns to the form with the error when the password is rejected after a successful verification', async () => {
      const { navigate } = await renderTask({
        environment: fapiEnvironment({ auth_config: { reverification: true } }),
        verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
      });
      demandReverificationOnce('/v1/me/change_password');
      const user = await fillPasswords();

      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      const verify = await screen.findByPlaceholderText('Enter your password');
      const retry = holdRequests('post', '/v1/me/change_password');
      await user.type(verify, 'hunter2{Enter}');
      await waitFor(() => expect(retry.requests).toHaveLength(1));
      retry.fail('unexpected_failure', 'Your password could not be reset right now.');

      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent('Your password could not be reset right now.'),
      );
      expect(screen.getByLabelText('New password')).toHaveValue('new-password-123');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('returns to the form with the draft and no error when the user closes a verification that could not start', async () => {
      const { fapi } = await renderTask({
        environment: fapiEnvironment({ auth_config: { reverification: true } }),
        verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
      });
      demandReverificationOnce('/v1/me/change_password');
      const user = await fillPasswords();
      const start = holdRequests('post', '/v1/client/sessions/:id/verify');

      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await waitFor(() => expect(start.requests).toHaveLength(1));
      start.fail('verification_failed', 'Unable to start verification.');
      await user.click(await screen.findByRole('button', { name: 'Close' }));

      expect(await screen.findByLabelText('New password')).toHaveValue('new-password-123');
      expect(screen.getByLabelText('Confirm password')).toHaveValue('new-password-123');
      expect(screen.getByRole('alert')).toHaveTextContent('');
      expect(fapi.passwordUpdates).toHaveLength(0);
    });

    it('keeps the card up, pending, while signing out after the new password was saved but the session could not continue', async () => {
      serveFapi({ client: fapiClient([pendingSession()]) });
      const { navigate } = await renderWithClerk(
        <TaskResetPassword
          redirectUrlComplete='/dashboard'
          fallback={<p>Loading…</p>}
        />,
      );
      const user = await fillPasswords();
      const touch = holdRequests('post', '/v1/client/sessions/:id/touch');
      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await waitFor(() => expect(touch.requests).toHaveLength(1));
      touch.fail('unexpected_failure', 'Your session could not continue.');
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Your session could not continue.'));

      navigate.mockImplementationOnce(() => new Promise<void>(() => {}));
      await user.click(screen.getByRole('button', { name: 'Sign out' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledOnce());
      expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.queryByText('Loading…')).toBeNull();
    });
    it('continues on a retry without changing the password again when only the session could not continue', async () => {
      const { fapi, navigate } = await renderTask();
      worker.use(
        http.post(
          fapiUrl('/v1/client/sessions/:id/touch'),
          () =>
            HttpResponse.json(
              {
                errors: [
                  {
                    code: 'unexpected_failure',
                    message: 'unexpected_failure',
                    long_message: 'Session could not be activated.',
                  },
                ],
              },
              { status: 400 },
            ),
          { once: true },
        ),
      );
      const user = await fillPasswords();

      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Session could not be activated.'));
      expect(fapi.passwordUpdates).toHaveLength(1);
      await user.click(screen.getByRole('button', { name: 'Reset password' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(fapi.passwordUpdates).toHaveLength(1);
      expect(fapi.client.sessions[0]?.status).toBe('active');
    });
  });

  describe('checking the password', () => {
    it('keeps the reset disabled until the confirmation matches', async () => {
      const { fapi } = await renderTask();
      const user = await fillPasswords('new-password-123', 'new-password-12');
      expect(screen.getByRole('button', { name: 'Reset password' })).toHaveAttribute('aria-disabled', 'true');
      await user.click(screen.getByLabelText('New password'));

      await waitFor(() =>
        expect(screen.getByLabelText('Confirm password')).toHaveAccessibleDescription("Passwords don't match."),
      );
      expect(screen.getByRole('button', { name: 'Reset password' })).toHaveAttribute('aria-disabled', 'true');
      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      expect(fapi.passwordUpdates).toHaveLength(0);

      await user.type(screen.getByLabelText('Confirm password'), '3');
      expect(screen.getByRole('button', { name: 'Reset password' })).not.toHaveAttribute('aria-disabled', 'true');

      await user.type(screen.getByLabelText('New password'), '4');
      expect(screen.getByRole('button', { name: 'Reset password' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('confirms the passwords match once the confirmation is typed', async () => {
      await renderTask();
      await fillPasswords();

      await waitFor(() =>
        expect(screen.getByLabelText('Confirm password')).toHaveAccessibleDescription('Passwords match.'),
      );
    });

    it('advises a weak password when the instance checks strength, without blocking the reset', async () => {
      const environment = fapiEnvironment();
      environment.user_settings.password_settings.show_zxcvbn = true;
      environment.user_settings.password_settings.min_zxcvbn_strength = 3;
      const { fapi } = await renderTask({ environment });
      const user = await fillPasswords('password123');

      await waitFor(() =>
        expect(screen.getByLabelText('New password')).toHaveAccessibleDescription(/Your password is not strong enough/),
      );
      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await waitFor(() => expect(fapi.passwordUpdates).toHaveLength(1));
    });

    it('lists the configured requirements beside the new password as the user types', async () => {
      const environment = fapiEnvironment();
      environment.user_settings.password_settings.require_uppercase = true;
      environment.user_settings.password_settings.require_numbers = true;
      await renderTask({ environment });
      const user = userEvent.setup();

      await user.type(await screen.findByLabelText('New password'), 'longpassword');

      await waitFor(() =>
        expect(screen.getByLabelText('New password')).toHaveAccessibleDescription(
          'Your password must contain a number and an uppercase letter.',
        ),
      );
    });

    it('shows a password Clerk rejects at the field and keeps the draft', async () => {
      const environment = fapiEnvironment();
      environment.user_settings.password_settings.min_length = 8;
      await renderTask({ environment });
      const user = await fillPasswords();
      const update = holdRequests('post', '/v1/me/change_password');

      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await waitFor(() => expect(update.requests).toHaveLength(1));
      update.fail('form_password_length_too_short', undefined, 'new_password');

      await waitFor(() =>
        expect(screen.getByLabelText('New password')).toHaveAccessibleDescription(
          'Your password must contain 8 or more characters.',
        ),
      );
      expect(screen.getByLabelText('New password')).toHaveValue('new-password-123');
      expect(screen.getByLabelText('Confirm password')).toHaveValue('new-password-123');
    });

    it('explains that the new password must differ from the current one', async () => {
      const { navigate } = await renderTask();
      const user = await fillPasswords();
      const update = holdRequests('post', '/v1/me/change_password');

      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await waitFor(() => expect(update.requests).toHaveLength(1));
      update.fail('form_new_password_matches_current', undefined, 'new_password');

      await waitFor(() =>
        expect(screen.getByLabelText('New password')).toHaveAccessibleDescription(
          'New password cannot be the same as the current password.',
        ),
      );
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('password managers', () => {
    it('gives password managers the account identifier beside the new password', async () => {
      const { container } = await renderTask();

      await screen.findByLabelText('New password');
      expect(container.querySelector('input[name="identifier"][autocomplete="username"]')).toHaveValue(
        'alice@example.com',
      );
    });

    it('gives password managers the username when the user has no email address', async () => {
      const { container } = await renderTask({
        sessions: [pendingSession(fapiUser({ id: 'user_1', username: 'alice' }))],
      });

      await screen.findByLabelText('New password');
      expect(container.querySelector('input[name="identifier"][autocomplete="username"]')).toHaveValue('alice');
    });
  });

  describe('signing out', () => {
    it('names the signed-in user and signs them out', async () => {
      const { fapi, navigate } = await renderTask();
      const user = userEvent.setup();

      expect(await screen.findByText('Signed in as alice@example.com')).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Sign out' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
      await act(() => Promise.resolve());
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
      expect(navigate.mock.calls).toEqual([['/']]);
      expect(fapi.client.sessions).toHaveLength(0);
    });

    it('locks the form while signing out', async () => {
      const { fapi } = await renderTask();
      const signOut = holdRequests('post', '/v1/client/sessions');
      const user = await fillPasswords();

      await user.click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(signOut.requests).toHaveLength(1));
      await user.keyboard('{Enter}');

      expect(screen.getByRole('button', { name: 'Reset password' })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByLabelText('New password')).toHaveAttribute('readonly');
      expect(fapi.passwordUpdates).toHaveLength(0);
      signOut.release();
    });

    it('asks for no password while signing out with the form empty', async () => {
      await renderTask();
      const signOut = holdRequests('post', '/v1/client/sessions');
      const newPassword = await screen.findByLabelText('New password');
      vi.useFakeTimers({ shouldAdvanceTime: true });
      onTestFinished(() => {
        vi.useRealTimers();
      });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      await user.click(newPassword);
      await user.click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(signOut.requests).toHaveLength(1));
      await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));

      expect(screen.queryByText(/must contain/)).toBeNull();
      signOut.release();
    });

    it('signs out from the verification prompt, keeping the card up until the page changes', async () => {
      const { fapi, navigate } = await renderTask({
        environment: fapiEnvironment({ auth_config: { reverification: true } }),
        verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
      });
      demandReverificationOnce('/v1/me/change_password');
      const user = await fillPasswords();
      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await screen.findByPlaceholderText('Enter your password');

      navigate.mockImplementation(() => new Promise(() => {}));
      await user.click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
      await act(() => Promise.resolve());

      expect(fapi.client.sessions).toHaveLength(0);
      expect(fapi.passwordUpdates).toHaveLength(0);
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByText('Signed in as alice@example.com')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Reset password' })).not.toHaveAttribute('aria-busy', 'true');
    });

    it('closes the verification prompt as soon as Sign out is chosen', async () => {
      const { navigate } = await renderTask({
        environment: fapiEnvironment({ auth_config: { reverification: true } }),
        verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
      });
      demandReverificationOnce('/v1/me/change_password');
      const user = await fillPasswords();
      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      await screen.findByPlaceholderText('Enter your password');
      const beforeSetActive = holdBeforeSetActive();

      await user.click(screen.getByRole('button', { name: 'Sign out' }));

      await waitFor(() => expect(screen.queryByPlaceholderText('Enter your password')).toBeNull());
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
      beforeSetActive.release();
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    });

    it('keeps Sign out disabled while the verification is checked and the verified reset runs', async () => {
      const { fapi, navigate } = await renderTask({
        environment: fapiEnvironment({ auth_config: { reverification: true } }),
        verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
      });
      demandReverificationOnce('/v1/me/change_password');
      const user = await fillPasswords();
      await user.click(screen.getByRole('button', { name: 'Reset password' }));
      const verify = await screen.findByPlaceholderText('Enter your password');
      const attempt = holdRequests('post', '/v1/client/sessions/:id/verify/attempt_first_factor');
      const retry = holdRequests('post', '/v1/me/change_password');
      const signOut = screen.getByRole('button', { name: 'Sign out' });
      expect(signOut).not.toHaveAttribute('aria-disabled', 'true');

      await user.type(verify, 'hunter2{Enter}');
      await waitFor(() => expect(attempt.requests).toHaveLength(1));
      expect(signOut).toHaveAttribute('aria-disabled', 'true');
      attempt.release();

      await waitFor(() => expect(retry.requests).toHaveLength(1));
      expect(signOut).toHaveAttribute('aria-disabled', 'true');
      await user.click(signOut);
      retry.release();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(fapi.client.sessions).toHaveLength(1);
    });

    it('names a user without an email address by their username', async () => {
      await renderTask({ sessions: [pendingSession(fapiUser({ id: 'user_1', username: 'alice' }))] });

      expect(await screen.findByText('Signed in as alice')).toBeVisible();
    });

    it('names a user with only a phone number by their phone number', async () => {
      const { container } = await renderTask({
        sessions: [
          pendingSession(
            fapiUser({
              id: 'user_1',
              phone_numbers: [fapiPhoneNumber({ id: 'phone_1', phone_number: '+15555550101' })],
              primary_phone_number_id: 'phone_1',
            }),
          ),
        ],
      });

      expect(await screen.findByText('Signed in as +15555550101')).toBeVisible();
      expect(container.querySelector('input[name="identifier"][autocomplete="username"]')).toHaveValue('+15555550101');
    });

    it('names a user with a username and an email address by their username, as the MFA setup task does', async () => {
      await renderTask({
        sessions: [
          pendingSession(
            fapiUser({
              id: 'user_1',
              username: 'alice',
              email_addresses: [fapiEmailAddress({ id: 'email_1', email_address: 'alice@example.com' })],
            }),
          ),
        ],
      });

      expect(await screen.findByText('Signed in as alice')).toBeVisible();
    });

    it('offers only the sign-out action when the user has neither an email address nor a username', async () => {
      await renderTask({ sessions: [pendingSession(fapiUser({ id: 'user_1' }))] });

      expect(await screen.findByRole('button', { name: 'Sign out' })).toBeVisible();
      expect(screen.queryByText(/Signed in as/)).toBeNull();
    });

    it('signs out only this account when other accounts are signed in', async () => {
      const bob = fapiUser({
        id: 'user_2',
        email_addresses: [fapiEmailAddress({ id: 'email_2', email_address: 'bob@example.com' })],
      });
      const { fapi, navigate } = await renderTask({
        sessions: [pendingSession(), fapiSession({ id: 'sess_2', user: bob })],
      });
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Sign out' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/after-single-sign-out'));
      await act(() => Promise.resolve());
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
      expect(navigate.mock.calls).toEqual([['/after-single-sign-out']]);
      expect(fapi.client.sessions.map(session => session.id)).toEqual(['sess_2']);
    });
  });
});
