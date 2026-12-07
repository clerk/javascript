import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { demandReverificationOnce, holdRequests, serveFapi } from '../../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEmailAddress,
  fapiEnterpriseAccount,
  fapiEnvironment,
  fapiSession,
  fapiUser,
} from '../../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { clear, click, press, query, type } from '../../../../__tests__/testing';
import { UserProfilePasswordSection } from '../user-profile-password-section';

const email = fapiEmailAddress({ id: 'idn_1', email_address: 'person@example.com' });
const alice = fapiUser({ id: 'user_1', email_addresses: [email] });

async function renderPassword(user = alice, environment = fapiEnvironment()) {
  const fapi = serveFapi({ environment, client: fapiClient([fapiSession({ id: 'sess_1', user })]) });
  await renderWithClerk(<UserProfilePasswordSection />);
  return fapi;
}

async function renderWithReverification(prepare?: () => void) {
  const fapi = serveFapi({
    environment: fapiEnvironment({ auth_config: { reverification: true } }),
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice })]),
    verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
  });
  prepare?.();
  demandReverificationOnce('/v1/me/change_password');
  await renderWithClerk(<UserProfilePasswordSection />);
  await click(query.button('Change password'));
  await type('new-password-123', query.labeled('New password'));
  await type('new-password-123', query.labeled('Confirm password'));
  await click(query.button('Save changes'));
  return { fapi };
}

async function fillPassword() {
  await click(query.button('Change password'));
  await type('old-secret', query.labeled('Current password'));
  await type('new-password-123', query.labeled('New password'));
  await type('new-password-123', query.labeled('Confirm password'));
}

describe('Changing a password', () => {
  it('omits a zero loading fallback in the standalone section', async () => {
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user: alice })]) });
    const loading = renderWithClerk(<UserProfilePasswordSection fallback={0} />);
    try {
      const hasFallback = query.text.maybe('0') !== null;
      expect(hasFallback).toBe(false);
    } finally {
      await loading;
    }
    expect(query.text('Password')).toBeInTheDocument();
  });

  it.each(['sign out', 'switch user', 'switch session'] as const)(
    'discards the password draft after %s',
    async change => {
      const fapi = serveFapi({
        client: fapiClient([
          fapiSession({ id: 'sess_1', user: alice }),
          fapiSession({ id: 'sess_2', user: change === 'switch user' ? fapiUser({ id: 'user_2' }) : alice }),
        ]),
      });
      const { clerk } = await renderWithClerk(<UserProfilePasswordSection />);
      await fillPassword();

      await act(() => (change === 'sign out' ? clerk.signOut() : clerk.setActive({ session: 'sess_2' })));

      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      expect(fapi.passwordUpdates).toHaveLength(0);
      if (change === 'sign out') {
        expect(query.text.maybe('Password')).toBeNull();
      } else {
        expect(clerk.session?.id).toBe('sess_2');
        await click(query.button('Change password'));
        expect(query.labeled('Current password')).toHaveValue('');
        expect(query.labeled('New password')).toHaveValue('');
        expect(query.labeled('Confirm password')).toHaveValue('');
      }
    },
  );

  it.each(['password mode', 'enterprise management'] as const)(
    'rejects saving an open dialog after the %s changes',
    async change => {
      const fapi = serveFapi({
        client: fapiClient([
          fapiSession({
            id: 'sess_1',
            user: fapiUser({
              ...alice,
              enterprise_accounts: [fapiEnterpriseAccount({ id: 'ent_1', active: false })],
            }),
          }),
        ]),
      });
      const { clerk } = await renderWithClerk(<UserProfilePasswordSection />);
      await fillPassword();
      const dialog = query.dialog();
      const currentUser = clerk.user;
      const account = currentUser?.enterpriseAccounts[0];
      if (!currentUser || !account) {
        throw new Error('Expected a signed-in user with an enterprise account');
      }
      if (change === 'password mode') {
        currentUser.passwordEnabled = false;
      } else {
        account.active = true;
      }
      await click(query.button('Save changes'));

      await waitFor(() => expect(query.alert()).toHaveTextContent('Password update is no longer available.'));
      expect(query.dialog()).toBe(dialog);
      expect(query.labeled('New password')).toHaveValue('new-password-123');
      expect(fapi.passwordUpdates).toHaveLength(0);
    },
  );

  it('shows an unexpected update failure in the dialog and keeps the draft', async () => {
    const fapi = serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user: alice })]) });
    const { clerk } = await renderWithClerk(<UserProfilePasswordSection />);
    if (!clerk.user) {
      throw new Error('Expected a signed-in user');
    }
    vi.spyOn(clerk.user, 'updatePassword').mockRejectedValueOnce(new Error('Connection interrupted'));
    await fillPassword();
    const dialog = query.dialog();
    await click(query.button('Save changes'));

    await waitFor(() => expect(query.alert()).toHaveTextContent('Something went wrong. Please try again.'));
    expect(dialog).not.toHaveTextContent('Connection interrupted');
    expect(query.labeled('Current password')).toHaveValue('old-secret');
    expect(query.labeled('New password')).toHaveValue('new-password-123');
    expect(query.labeled('Confirm password')).toHaveValue('new-password-123');
    expect(fapi.passwordUpdates).toHaveLength(0);

    await click(query.button('Save changes'));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.passwordUpdates).toHaveLength(1);
  });

  it('keeps showing the length rule when the strength checker cannot load, then reports the failure', async () => {
    const environment = fapiEnvironment();
    environment.user_settings.password_settings.show_zxcvbn = true;
    serveFapi({ environment, client: fapiClient([fapiSession({ id: 'sess_1', user: alice })]) });
    const { clerk } = await renderWithClerk(<UserProfilePasswordSection />);
    const modules = clerk.__internal_moduleManager;
    if (!modules) {
      throw new Error('Expected a module manager');
    }
    vi.spyOn(modules, 'import').mockRejectedValue(new Error('Failed to load password strength checker'));
    await click(query.button('Change password'));
    await waitFor(() => expect(query.labeled('Current password')).toHaveFocus());
    await type('new', query.labeled('New password'));
    await waitFor(() =>
      expect(query.labeled('New password')).toHaveAccessibleDescription(
        'Your password must contain 8 or more characters.',
      ),
    );
    await type('-password-123', query.labeled('New password'));

    await waitFor(() =>
      expect(query.labeled('New password')).toHaveAccessibleDescription('Something went wrong. Please try again.'),
    );
  });

  it('sends the update to Clerk and closes after it succeeds', async () => {
    const fapi = await renderPassword();
    await fillPassword();
    await click(query.checkbox('Sign out of all other devices'));
    await click(query.button('Save changes'));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.passwordUpdates[0]?.get('current_password')).toBe('old-secret');
    expect(fapi.passwordUpdates[0]?.get('new_password')).toBe('new-password-123');
    expect(fapi.passwordUpdates[0]?.get('sign_out_of_other_sessions')).toBe('false');
  });

  it('stays busy until the update finishes and prevents duplicate saves', async () => {
    await renderPassword();
    await fillPassword();
    const update = holdRequests('post', '/v1/me/change_password');

    await click(query.button('Save changes'));
    await waitFor(() => expect(update.requests).toHaveLength(1));
    expect(query.labeled('New password')).toHaveAttribute('aria-disabled', 'true');
    expect(query.labeled('New password')).toHaveAttribute('readonly');
    expect(query.button('Save changes')).toHaveAttribute('aria-busy', 'true');
    expect(query.button('Save changes')).toHaveAttribute('aria-disabled', 'true');
    await press.Enter();
    expect(update.requests).toHaveLength(1);
    expect(query.dialog()).toBeInTheDocument();

    update.release();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
  });

  it('skips the current password and asks to verify before saving when reverification is on', async () => {
    const { fapi } = await renderWithReverification();

    expect(query.labeled.maybe('Current password')).toBeNull();
    const field = await screen.findByPlaceholderText('Enter your password');
    expect(fapi.passwordUpdates).toHaveLength(0);
    await type('hunter2\n', field);

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.passwordUpdates).toHaveLength(1);
  });

  it('closes without saving when verification is dismissed, and reopens on an empty form', async () => {
    const { fapi } = await renderWithReverification();

    await screen.findByPlaceholderText('Enter your password');
    await press.Escape();

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.passwordUpdates).toHaveLength(0);
    await click(query.button('Change password'));
    expect(query.labeled('New password')).toHaveValue('');
    expect(query.button('Save changes')).toBeVisible();
  });

  it('cancels an in-progress password verification when the active session changes', async () => {
    const fapi = serveFapi({
      environment: fapiEnvironment({ auth_config: { reverification: true } }),
      client: fapiClient([fapiSession({ id: 'sess_1', user: alice }), fapiSession({ id: 'sess_2', user: alice })]),
      verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
    });
    demandReverificationOnce('/v1/me/change_password');
    const { clerk } = await renderWithClerk(<UserProfilePasswordSection />);
    await click(query.button('Change password'));
    await type('new-password-123', query.labeled('New password'));
    await type('new-password-123', query.labeled('Confirm password'));
    await click(query.button('Save changes'));
    await screen.findByPlaceholderText('Enter your password');

    await act(() => clerk.setActive({ session: 'sess_2' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.passwordUpdates).toHaveLength(0);
  });

  it('returns to the form with the field error when the save fails after verifying', async () => {
    const updates: Array<ReturnType<typeof holdRequests>> = [];
    const { fapi } = await renderWithReverification(() => {
      updates.push(holdRequests('post', '/v1/me/change_password'));
    });
    const update = updates[0];

    await type('hunter2\n', await screen.findByPlaceholderText('Enter your password'));
    await waitFor(() => expect(update.requests).toHaveLength(1));
    update.fail('form_password_pwned', undefined, 'new_password');

    const field = await query.labeled.wait('New password');
    expect(field).toHaveValue('new-password-123');
    await waitFor(() => expect(field).toHaveAccessibleDescription(/found as part of a breach/));
    await waitFor(() => expect(field).toHaveFocus());
    expect(fapi.passwordUpdates).toHaveLength(0);
  });

  it('closes the dialog from the verification error card', async () => {
    const { fapi } = await renderWithReverification(() =>
      holdRequests('post', '/v1/client/sessions/sess_1/verify').fail('some_new_error', 'Nope'),
    );

    expect(await query.text.wait('Something went wrong')).toBeVisible();
    const buttons = query.button.all('Close');
    await click(buttons[buttons.length - 1]);

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.passwordUpdates).toHaveLength(0);
  });

  it('shows a direct API error and keeps the draft without retrying automatically', async () => {
    const fapi = await renderPassword();
    await fillPassword();
    const update = holdRequests('post', '/v1/me/change_password');

    await click(query.button('Save changes'));
    await waitFor(() => expect(update.requests).toHaveLength(1));
    update.fail('form_param_invalid');

    await waitFor(() => expect(query.alert()).toHaveTextContent('form_param_invalid'));
    expect(query.labeled('New password')).toHaveValue('new-password-123');
    expect(update.requests).toHaveLength(1);
    serveFapi(fapi);
    await click(query.button('Save changes'));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.passwordUpdates).toHaveLength(1);
  });

  it('shows a password error at the field and keeps the draft', async () => {
    await renderPassword();
    await fillPassword();
    const update = holdRequests('post', '/v1/me/change_password');

    await click(query.button('Save changes'));
    await waitFor(() => expect(update.requests).toHaveLength(1));
    update.fail('form_password_pwned', undefined, 'new_password');

    await waitFor(() =>
      expect(query.labeled('New password')).toHaveAccessibleDescription(
        'This password has been found as part of a breach and can not be used, please try another password instead.',
      ),
    );
    expect(query.labeled('Confirm password')).toHaveValue('new-password-123');
    expect(query.alert().textContent).toBe('');
  });

  it('shows an incorrect current password error at the field and keeps the draft', async () => {
    await renderPassword();
    await fillPassword();
    const update = holdRequests('post', '/v1/me/change_password');

    await click(query.button('Save changes'));
    await waitFor(() => expect(update.requests).toHaveLength(1));
    update.fail('form_password_incorrect', undefined, 'current_password');

    await waitFor(() =>
      expect(query.labeled('Current password')).toHaveAccessibleDescription('Your current password is incorrect.'),
    );
    expect(query.labeled('Current password')).toHaveValue('old-secret');
    expect(query.labeled('New password')).toHaveValue('new-password-123');
    expect(query.labeled('Confirm password')).toHaveValue('new-password-123');
    expect(query.alert().textContent).toBe('');
  });

  it('sets a first password without asking for the current one', async () => {
    const fapi = await renderPassword(fapiUser({ ...alice, password_enabled: false }));
    await click(query.button('Set password'));
    expect(query.labeled.maybe('Current password')).toBeNull();
    await type('new-password-123', query.labeled('New password'));
    await type('new-password-123', query.labeled('Confirm password'));
    await click(query.button('Save changes'));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.passwordUpdates[0]?.has('current_password')).toBe(false);
    await waitFor(() => expect(query.button('Change password')).toBeInTheDocument());
  });

  it('hides the section when a loaded user has no active session', async () => {
    serveFapi({
      client: fapiClient([
        fapiSession({
          id: 'sess_1',
          user: fapiUser({ ...alice, enterprise_accounts: [fapiEnterpriseAccount({ id: 'ent_1' })] }),
        }),
      ]),
    });
    const { clerk, rerender } = await renderWithClerk(<UserProfilePasswordSection />);
    expect(query.text('Managed by Company SSO')).toBeInTheDocument();
    const resources = clerk.__internal_lastEmittedResources;
    if (!resources?.user) {
      throw new Error('Expected a loaded user resource');
    }
    clerk.__internal_lastEmittedResources = { ...resources, session: null };

    await rerender(<UserProfilePasswordSection />);

    expect(query.text.maybe('Password')).toBeNull();
    expect(query.text.maybe('Managed by Company SSO')).toBeNull();
  });

  it('hides the section when instance passwords are disabled', async () => {
    const environment = fapiEnvironment();
    environment.user_settings.attributes.password.enabled = false;
    await renderPassword(alice, environment);

    expect(query.button.maybe('Change password')).toBeNull();
  });

  it.each([true, false])('shows the managed view when passwordEnabled is %s', async passwordEnabled => {
    await renderPassword(
      fapiUser({
        ...alice,
        password_enabled: passwordEnabled,
        enterprise_accounts: [
          fapiEnterpriseAccount({ id: 'inactive', active: false, enterprise_connection: null }),
          fapiEnterpriseAccount({ id: 'ent_1' }),
        ],
      }),
    );

    expect(query.text(/Managed by|Your password can currently/)).toHaveTextContent('Managed by Company SSO');
    if (!passwordEnabled) {
      expect(query.text('No password set')).toBeVisible();
    }
    expect(query.button.maybe('Change password')).toBeNull();
    expect(query.button.maybe('Set password')).toBeNull();
  });

  it('keeps the managed view when connection details are unavailable', async () => {
    await renderPassword(
      fapiUser({
        ...alice,
        enterprise_accounts: [fapiEnterpriseAccount({ id: 'ent_1', enterprise_connection: null })],
      }),
    );

    expect(query.text('Managed by your enterprise connection')).toBeInTheDocument();
    expect(query.button.maybe('Change password')).toBeNull();
  });

  it('shows the generic provider label when the enterprise connection name is blank', async () => {
    const account = fapiEnterpriseAccount({ id: 'ent_1' });
    if (!account.enterprise_connection) {
      throw new Error('Expected an enterprise connection');
    }
    account.enterprise_connection.name = '';
    await renderPassword(fapiUser({ ...alice, enterprise_accounts: [account] }));

    expect(query.text('Managed by your enterprise connection')).toBeInTheDocument();
    expect(query.button.maybe('Change password')).toBeNull();
    expect(query.button.maybe('Set password')).toBeNull();
  });

  it('focuses the current password and clears the draft after cancellation', async () => {
    await renderPassword();
    await click(query.button('Change password'));
    await waitFor(() => expect(query.labeled('Current password')).toHaveFocus());
    await type('draft-secret', query.labeled('New password'));
    await click(query.button('Cancel'));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());

    await click(query.button('Change password'));
    expect(query.labeled('New password')).toHaveValue('');
    await waitFor(() => expect(query.labeled('Current password')).toHaveFocus());
  });

  it('keeps a confirmation mismatch visible after its field is cleared', async () => {
    await renderPassword();
    await click(query.button('Change password'));
    await waitFor(() => expect(query.labeled('Current password')).toHaveFocus());
    await type('new-password-123', query.labeled('New password'));
    await type('new-password-12', query.labeled('Confirm password'));
    await click(query.labeled('New password'));
    await waitFor(() =>
      expect(query.labeled('Confirm password')).toHaveAccessibleDescription("Passwords don't match."),
    );
    await clear(query.labeled('Confirm password'));

    expect(query.labeled('New password')).toHaveValue('new-password-123');
    expect(query.labeled('Confirm password')).toHaveValue('');
    await waitFor(() =>
      expect(query.labeled('Confirm password')).toHaveAccessibleDescription("Passwords don't match."),
    );
    expect(query.button('Save changes')).toHaveAttribute('aria-disabled', 'true');
  });

  it('reveals and hides the current password on request', async () => {
    await renderPassword();
    await click(query.button('Change password'));
    const current = query.labeled('Current password');
    expect(current).toHaveAttribute('type', 'password');

    await click(query.button.all('Show password')[0]);
    expect(current).toHaveAttribute('type', 'text');
    await click(query.button('Hide password'));
    expect(current).toHaveAttribute('type', 'password');
  });

  it('shows the password rule and leaves matching passwords eligible for a server check', async () => {
    const environment = fapiEnvironment();
    environment.user_settings.password_settings.min_length = 8;
    const fapi = await renderPassword(alice, environment);
    await click(query.button('Change password'));
    await type('old-secret', query.labeled('Current password'));
    await type('short', query.labeled('New password'));
    await waitFor(() =>
      expect(query.labeled('New password')).toHaveAccessibleDescription(
        'Your password must contain 8 or more characters.',
      ),
    );
    await type('short', query.labeled('Confirm password'));
    await click(query.button('Save changes'));

    await waitFor(() => expect(fapi.passwordUpdates).toHaveLength(1));
    expect(fapi.passwordUpdates[0]?.get('new_password')).toBe('short');
  });

  it('shows the minimum length as an error after an empty new password is left', async () => {
    await renderPassword();
    await click(query.button('Change password'));
    await waitFor(() => expect(query.labeled('Current password')).toHaveFocus());
    await click(query.labeled('New password'));
    expect(query.labeled('New password')).not.toHaveAccessibleDescription(
      'Your password must contain 8 or more characters.',
    );

    await click(query.labeled('Confirm password'));

    await waitFor(() =>
      expect(query.labeled('New password')).toHaveAccessibleDescription(
        'Your password must contain 8 or more characters.',
      ),
    );
    expect(query.labeled('New password')).toHaveAttribute('aria-invalid', 'true');
  });

  it('lists the configured complexity requirements beside the new password', async () => {
    const environment = fapiEnvironment();
    environment.user_settings.password_settings.require_uppercase = true;
    environment.user_settings.password_settings.require_numbers = true;
    await renderPassword(alice, environment);
    await click(query.button('Change password'));
    await waitFor(() => expect(query.labeled('Current password')).toHaveFocus());
    await type('longpassword', query.labeled('New password'));

    await waitFor(() =>
      expect(query.labeled('New password')).toHaveAccessibleDescription(
        'Your password must contain a number and an uppercase letter.',
      ),
    );
  });

  it('advises a weak password without blocking a server check', async () => {
    const environment = fapiEnvironment();
    environment.user_settings.password_settings.show_zxcvbn = true;
    environment.user_settings.password_settings.min_zxcvbn_strength = 3;
    const fapi = await renderPassword(alice, environment);
    await click(query.button('Change password'));
    await type('old-secret', query.labeled('Current password'));
    await type('password123', query.labeled('New password'));
    await type('password123', query.labeled('Confirm password'));

    await waitFor(() =>
      expect(query.labeled('New password')).toHaveAccessibleDescription(/Your password is not strong enough/),
    );
    await click(query.button('Save changes'));
    await waitFor(() => expect(fapi.passwordUpdates).toHaveLength(1));
  });

  it('does not judge password strength when the instance turns the checker off', async () => {
    const environment = fapiEnvironment();
    environment.user_settings.password_settings.min_zxcvbn_strength = 3;
    await renderPassword(alice, environment);
    await click(query.button('Change password'));
    await type('password123', query.labeled('New password'));

    await waitFor(() =>
      expect(query.labeled('New password')).toHaveAccessibleDescription(
        'Your password meets all the necessary requirements.',
      ),
    );
  });
});

describe('Deferred password behavior', () => {
  it.todo('shows a password section skeleton while loading without a custom fallback');
});
