import type { UserJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { type FakeFapiState, holdRequests, serveFapi, VERIFICATION_CODE } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEmailAddress,
  fapiPhoneNumber,
  fapiSession,
  fapiUser,
  fapiVerification,
} from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { clear, click, query, type } from '../../../__tests__/testing';
import { mfaEnvironment } from '../../user-profile/user-profile-mfa-section/__tests__/mfa-feature-setup';
import { TaskSetupMFA } from '../task-setup-mfa';

const email = fapiEmailAddress({ id: 'email_1', email_address: 'alice@example.com' });
const verifiedPhone = fapiPhoneNumber({
  id: 'phone_1',
  phone_number: '+15555550101',
  verification: fapiVerification('phone_code', { status: 'verified' }),
});

function alice(overrides: Partial<UserJSON> = {}) {
  return fapiUser({ id: 'user_1', email_addresses: [email], ...overrides });
}

function pendingSession(
  user: UserJSON,
  tasks: { key: 'setup-mfa' | 'choose-organization' }[] = [{ key: 'setup-mfa' }],
) {
  return fapiSession({ id: 'sess_1', user, status: 'pending', tasks });
}

function smsOnlyEnvironment() {
  const environment = mfaEnvironment();
  environment.user_settings.attributes.authenticator_app.used_for_second_factor = false;
  environment.user_settings.attributes.authenticator_app.second_factors = [];
  return environment;
}

function authenticatorOnlyEnvironment() {
  const environment = mfaEnvironment();
  environment.user_settings.attributes.phone_number.used_for_second_factor = false;
  environment.user_settings.attributes.phone_number.second_factors = [];
  return environment;
}

async function renderTask({
  user = alice(),
  environment = mfaEnvironment(),
  session = pendingSession(user),
}: {
  user?: UserJSON;
  environment?: ReturnType<typeof mfaEnvironment>;
  session?: ReturnType<typeof fapiSession>;
} = {}) {
  const fapi = serveFapi({ environment, client: fapiClient([session]) });
  const rendered = await renderWithClerk(<TaskSetupMFA redirectUrlComplete='/dashboard' />);
  return { fapi, ...rendered };
}

function resolveTask(fapi: FakeFapiState) {
  fapi.client = {
    ...fapi.client,
    sessions: fapi.client.sessions.map(session => ({ ...session, status: 'active', tasks: null })),
  };
}

describe('TaskSetupMFA', () => {
  it('offers each method the instance uses for a second factor', async () => {
    await renderTask();

    expect(await query.heading.wait('Set up two-step verification')).toBeVisible();
    expect(query.button(/Authenticator app/)).toBeVisible();
    expect(query.button(/SMS code/)).toBeVisible();
    expect(query.text('Signed in as alice@example.com')).toBeVisible();
  });

  it('sets up an authenticator app, shows the backup codes, and continues once the task is done', async () => {
    const { fapi, navigate } = await renderTask();

    await click(await query.button.wait(/Authenticator app/));
    const code = await query.textbox.wait('Verification code');
    resolveTask(fapi);
    await type('123456', code);

    expect(await query.heading.wait('Authenticator app verification enabled')).toBeVisible();
    const codes = query.list('Backup codes');
    expect(within(codes).getAllByRole('listitem')).toHaveLength(10);
    expect(within(codes).getByText('CODE0001')).toBeVisible();
    expect(fapi.mfa.totpAttempts).toEqual(['123456']);

    await click(query.button('Continue'));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
  });

  it('activates the session and lets Continue be retried when the next page fails to open', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { clerk, fapi, navigate } = await renderTask();
    navigate.mockRejectedValueOnce(new Error('Navigation failed'));

    await click(await screen.findByRole('button', { name: /Authenticator app/ }));
    const code = await screen.findByRole('textbox', { name: 'Verification code' });
    resolveTask(fapi);
    await type('123456', code);
    await click(await screen.findByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Something went wrong. Please try again.')).toBeVisible();
    expect(clerk.session?.status).toBe('active');
    expect(screen.getByRole('list', { name: 'Backup codes' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled();

    await click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(navigate.mock.calls).toEqual([['/dashboard'], ['/dashboard']]));
  });

  it('keeps the same authenticator secret after going back to the methods', async () => {
    const { fapi } = await renderTask();

    await click(await query.button.wait(/Authenticator app/));
    await query.textbox.wait('Verification code');
    await click(query.button('Back'));
    await click(await query.button.wait(/Authenticator app/));

    expect(await query.textbox.wait('Verification code')).toBeVisible();
    expect(fapi.mfa.totpCreations).toBe(1);
  });

  it('shows an incorrect authenticator code and accepts a retry', async () => {
    await renderTask();

    await click(await query.button.wait(/Authenticator app/));
    const code = await query.textbox.wait('Verification code');
    await type('000000', code);
    expect(await query.text.wait('Incorrect code')).toBeVisible();

    await clear(code);
    await type('123456', code);
    expect(await query.heading.wait('Authenticator app verification enabled')).toBeVisible();
  });

  it('opens on the authenticator app when it is the only method', async () => {
    const { fapi } = await renderTask({ environment: authenticatorOnlyEnvironment() });

    expect(await query.textbox.wait('Verification code')).toBeVisible();
    expect(fapi.mfa.totpCreations).toBe(1);
  });

  it('opens on SMS when it is the only method, and reserves a verified phone', async () => {
    const { fapi } = await renderTask({
      user: alice({ phone_numbers: [verifiedPhone] }),
      environment: smsOnlyEnvironment(),
    });

    expect(await query.combobox.wait(/Phone number/)).toBeVisible();
    await click(query.button('Continue'));

    expect(await query.heading.wait('SMS code verification enabled')).toBeVisible();
    expect(fapi.mfa.phoneUpdates).toContainEqual({ id: 'phone_1', reserved: true, default: undefined });
  });

  it('keeps showing the chosen phone while it is being reserved', async () => {
    await renderTask({ user: alice({ phone_numbers: [verifiedPhone] }), environment: smsOnlyEnvironment() });
    const picker = await screen.findByRole('combobox', { name: /Phone number/ });
    expect(picker).toHaveTextContent('+1 (555) 555-0101');
    const held = holdRequests('get', '/v1/me');
    await click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(held.requests).toHaveLength(1));
    try {
      expect(screen.getByRole('combobox', { name: /Phone number/ })).toHaveTextContent('+1 (555) 555-0101');
    } finally {
      held.release();
    }
    expect(await screen.findByRole('heading', { name: 'SMS code verification enabled' })).toBeVisible();
  });

  it('adds and verifies a new phone number', async () => {
    const { fapi } = await renderTask({ environment: smsOnlyEnvironment() });

    await type('5555550123', await query.textbox.wait('Phone'));
    await click(query.button('Send code'));
    await type(VERIFICATION_CODE, await query.textbox.wait('Verification code'));

    expect(await query.heading.wait('SMS code verification enabled')).toBeVisible();
    expect(fapi.mfa.phoneCreations).toEqual(['+15555550123']);
    expect(fapi.mfa.phoneUpdates).toContainEqual({ id: 'phone_1', reserved: true, default: undefined });
  });

  it('does not offer the primary phone when it is the only way to sign in', async () => {
    await renderTask({
      user: fapiUser({ id: 'user_1', phone_numbers: [verifiedPhone], primary_phone_number_id: 'phone_1' }),
      environment: smsOnlyEnvironment(),
    });

    expect(await query.textbox.wait('Phone')).toBeVisible();
    expect(query.combobox.maybe(/Phone number/)).toBeNull();
  });

  it('leaves for redirectUrlComplete when the session has no setup-mfa task', async () => {
    const user = alice();
    const { navigate } = await renderTask({ session: fapiSession({ id: 'sess_1', user }) });

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
    expect(query.heading.maybe('Set up two-step verification')).toBeNull();
  });

  it('keeps the backup codes up, Continue pending, while the browser leaves', async () => {
    const { navigate } = await renderTask();
    await click(await screen.findByRole('button', { name: /Authenticator app/ }));
    await type('123456', await screen.findByRole('textbox', { name: 'Verification code' }));
    await screen.findByRole('heading', { name: 'Authenticator app verification enabled' });
    navigate.mockImplementation(() => new Promise(() => {}));

    await click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
    await act(() => Promise.resolve());

    expect(screen.getByRole('heading', { name: 'Authenticator app verification enabled' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps Continue pending once the navigation settles on the same page', async () => {
    const { navigate } = await renderTask();
    await click(await screen.findByRole('button', { name: /Authenticator app/ }));
    await type('123456', await screen.findByRole('textbox', { name: 'Verification code' }));
    await screen.findByRole('heading', { name: 'Authenticator app verification enabled' });

    await click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
    await act(() => Promise.resolve());

    expect(screen.getByRole('button', { name: 'Continue' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
  });

  it('locks the methods while signing out', async () => {
    const { fapi } = await renderTask();
    await screen.findByRole('heading', { name: 'Set up two-step verification' });
    const signOut = holdRequests('post', '/v1/client/sessions');

    await click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(signOut.requests).toHaveLength(1));
    await click(screen.getByRole('button', { name: /Authenticator app/ }));

    expect(screen.getByRole('button', { name: /Authenticator app/ })).toBeDisabled();
    expect(screen.queryByRole('textbox', { name: 'Verification code' })).toBeNull();
    expect(fapi.mfa.totpCreations).toBe(0);
    signOut.release();
  });

  it('keeps the card up, Sign out pending, while the browser leaves after signing out', async () => {
    const { navigate } = await renderTask();
    await screen.findByRole('heading', { name: 'Set up two-step verification' });
    navigate.mockImplementation(() => new Promise(() => {}));

    await click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    await act(() => Promise.resolve());

    expect(screen.getByRole('heading', { name: 'Set up two-step verification' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('signs out from the footer', async () => {
    const { fapi, navigate } = await renderTask();

    await click(await query.button.wait('Sign out'));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(fapi.client.sessions).toEqual([]);
  });
});
