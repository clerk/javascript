import type { EmailAddressJSON, EnterpriseAccountConnectionJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import {
  demandReverificationOnce,
  type FakeFapiSeed,
  fapiUrl,
  holdRequests,
  serveFapi,
  VERIFICATION_CODE,
  verifyEmailOutOfBand,
  worker,
} from '../../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEmailAddress,
  fapiEnterpriseAccount,
  fapiEnvironment,
  fapiSession,
  fapiUser,
  fapiVerification,
} from '../../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { InRoutingScope } from '../../../../__tests__/feature/routing';
import { click, doubleClick, press, query, type } from '../../../../__tests__/testing';
import { UserProfileEmailSection } from '../user-profile-email-section';

const VERIFIED = fapiVerification('email_code', { status: 'verified' });
const PRIMARY = fapiEmailAddress({ id: 'idn_primary', email_address: 'alice@example.com', verification: VERIFIED });

function signedInWithEmails(emails: EmailAddressJSON[], environment = fapiEnvironment()): FakeFapiSeed {
  const user = fapiUser({
    id: 'user_1',
    first_name: 'Alice',
    last_name: 'Smith',
    username: 'alicesmith',
    email_addresses: emails,
    primary_email_address_id: emails[0]?.id ?? null,
  });
  return { environment, client: fapiClient([fapiSession({ id: 'sess_1', user })]) };
}

const verifiesByLink = fapiEnvironment({ attributes: { email_address: { verifications: ['email_link'] } } });

async function renderSection(seed: FakeFapiSeed) {
  const fapi = serveFapi(seed);
  const view = await renderWithClerk(<UserProfileEmailSection />);
  return { ...view, fapi };
}

const emailRow = () => query.group('Email');
const emailsListed = (row = emailRow()) =>
  within(row)
    .queryAllByText(/@/)
    .map(node => node.textContent);

async function manageEmail(label: string, action: string) {
  await click(within(emailRow()).getByRole('button', { name: `Manage ${label}` }));
  await click(query.menuitem(action));
}

async function enterCode(code: string) {
  const input = await query.textbox.wait('Verification code');
  await waitFor(() => expect(input).not.toHaveAttribute('aria-disabled'));
  await click(input);
  await type(code);
}

describe('the user profile email section', () => {
  it('holds the menu and row order while setting an address as primary, then returns focus', async () => {
    const other = fapiEmailAddress({ id: 'idn_other', email_address: 'bob@example.com', verification: VERIFIED });
    await renderSection(signedInWithEmails([PRIMARY, other]));
    const primary = holdRequests('post', '/v1/me');
    try {
      await manageEmail('bob@example.com', 'Set as primary');
      await waitFor(() => expect(primary.requests).toHaveLength(1));
      const menu = query.menu();
      const item = within(menu).getByRole('menuitem', { name: 'Set as primary' });
      expect(item).toHaveAttribute('aria-busy', 'true');
      const manage = query.button('Manage bob@example.com');
      expect(manage).toHaveAttribute('aria-disabled', 'true');
      expect(within(menu).getByRole('menuitem', { name: 'Remove email' })).toHaveAttribute('aria-disabled', 'true');
      expect(query.alertdialog.maybe()).toBeNull();
      expect(query.button('Add email')).toBeDisabled();
      expect(await within(item).findByRole('progressbar', { name: 'Set as primary' })).toBeVisible();
      expect(emailsListed()).toEqual(['alice@example.com', 'bob@example.com']);
    } finally {
      primary.release();
      await waitFor(() =>
        expect(within(emailRow()).getByText('bob@example.com').parentElement).toHaveTextContent('Primary'),
      );
    }
    expect(query.button('Manage bob@example.com')).not.toHaveAttribute('aria-disabled', 'true');
    await waitFor(() => expect(query.menu.maybe()).toBeNull());
    expect(emailsListed()).toEqual(['alice@example.com', 'bob@example.com']);
    expect(query.button('Manage bob@example.com')).toHaveFocus();
    expect(query.progressbar.maybe('Set as primary')).toBeNull();
  });

  it('sets an address as primary once when Set as primary is double-clicked', async () => {
    const other = fapiEmailAddress({ id: 'idn_other', email_address: 'bob@example.com', verification: VERIFIED });
    const { fapi } = await renderSection(signedInWithEmails([PRIMARY, other]));
    const primary = holdRequests('post', '/v1/me');

    await click(within(emailRow()).getByRole('button', { name: 'Manage bob@example.com' }));
    await doubleClick(query.menuitem('Set as primary'));
    await waitFor(() => expect(primary.requests).toHaveLength(1));

    primary.release();
    await waitFor(() => expect(fapi.client.sessions[0]?.user?.primary_email_address_id).toBe('idn_other'));
    expect(primary.requests).toHaveLength(1);
  });

  it('adds an address and verifies the code it was sent', async () => {
    await renderSection(signedInWithEmails([]));
    expect(emailRow()).toHaveTextContent('No email addresses added');

    await click(query.button('Add email'));
    await type('new@example.com', query.textbox('Email'));
    await click(query.button('Continue'));
    await enterCode(VERIFICATION_CODE);

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(emailsListed()).toEqual(['new@example.com']);
    expect(emailRow()).not.toHaveTextContent('Unverified');
  });

  it('says something went wrong when sending the code fails without details', async () => {
    await renderSection(signedInWithEmails([]));
    worker.use(
      http.post(fapiUrl('/v1/me/email_addresses/:id/prepare_verification'), () =>
        HttpResponse.json({ errors: [] }, { status: 500 }),
      ),
    );

    await click(query.button('Add email'));
    await type('new@example.com', query.textbox('Email'));
    await click(query.button('Continue'));

    expect(await query.text.wait('Something went wrong. Please try again.')).toBeInTheDocument();
  });

  it('holds the code field until the code has been sent', async () => {
    await renderSection(signedInWithEmails([]));
    const prepare = holdRequests('post', '/v1/me/email_addresses/:id/prepare_verification');

    await click(query.button('Add email'));
    await type('new@example.com', query.textbox('Email'));
    await click(query.button('Continue'));
    await waitFor(() => expect(prepare.requests).toHaveLength(1));

    expect(await query.textbox.wait('Verification code')).toHaveAttribute('aria-disabled', 'true');

    prepare.release();
    await enterCode(VERIFICATION_CODE);

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(emailsListed()).toEqual(['new@example.com']);
  });

  it('verifies an address left unverified', async () => {
    const pending = fapiEmailAddress({ id: 'idn_pending', email_address: 'pending@example.com' });
    await renderSection(signedInWithEmails([PRIMARY, pending]));
    expect(within(emailRow()).getByText('pending@example.com').parentElement).toHaveTextContent('Unverified');

    await manageEmail('pending@example.com', 'Verify');
    await enterCode(VERIFICATION_CODE);

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await waitFor(() =>
      expect(within(emailRow()).getByText('pending@example.com').parentElement).not.toHaveTextContent('Unverified'),
    );
  });

  it('holds the menu open with a spinner on Verify until the code is sent', async () => {
    const pending = fapiEmailAddress({ id: 'idn_pending', email_address: 'pending@example.com' });
    await renderSection(signedInWithEmails([PRIMARY, pending]));
    const prepare = holdRequests('post', '/v1/me/email_addresses/:id/prepare_verification');

    try {
      await manageEmail('pending@example.com', 'Verify');
      await waitFor(() => expect(prepare.requests).toHaveLength(1));
      expect(query.menu()).toBeVisible();
      expect(query.menuitem('Verify')).toHaveAttribute('aria-busy', 'true');
      expect(await query.progressbar.wait('Verify')).toBeVisible();
      expect(query.dialog.maybe()).toBeNull();
    } finally {
      prepare.release();
    }

    await enterCode(VERIFICATION_CODE);
    expect(query.menu.maybe()).toBeNull();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
  });

  it('waits for the emailed link when the instance verifies by link, then closes once it is opened', async () => {
    const pending = fapiEmailAddress({ id: 'idn_pending', email_address: 'pending@example.com' });
    const { fapi } = await renderSection(signedInWithEmails([PRIMARY, pending], verifiesByLink));
    const poll = holdRequests('get', '/v1/me/email_addresses/:id');

    await manageEmail('pending@example.com', 'Verify');
    const dialog = await query.dialog.wait('Verify your email');
    await waitFor(() => expect(dialog).toHaveTextContent('Open the link we sent to pending@example.com'));
    expect(query.textbox.maybe('Verification code')).toBeNull();
    await waitFor(() => expect(poll.requests).toHaveLength(1));

    verifyEmailOutOfBand(fapi, 'idn_pending');
    poll.release();

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
  });

  it('points the emailed link back at the profile it was sent from', async () => {
    const pending = fapiEmailAddress({ id: 'idn_pending', email_address: 'pending@example.com' });
    serveFapi(signedInWithEmails([PRIMARY, pending], verifiesByLink));
    await renderWithClerk(
      <InRoutingScope path='/modal/user'>
        <UserProfileEmailSection />
      </InRoutingScope>,
    );
    const prepare = holdRequests('post', '/v1/me/email_addresses/:id/prepare_verification');

    await manageEmail('pending@example.com', 'Verify');

    await waitFor(() => expect(prepare.requests).toHaveLength(1));
    const body = new URLSearchParams(await prepare.requests[0]?.text());
    expect(body.get('strategy')).toBe('email_link');
    const returned = new URL(body.get('redirect_url') || '');
    expect(returned.origin + returned.pathname).toBe(window.location.origin + window.location.pathname);
    expect(returned.searchParams.get('l.modal.user')).toBe('');
    expect(returned.searchParams.get('__clerk_mosaic_user_profile')).toBe('verify');

    prepare.release();
  });

  it('leaves the address unverified when the link dialog is dismissed', async () => {
    const pending = fapiEmailAddress({ id: 'idn_pending', email_address: 'pending@example.com' });
    await renderSection(signedInWithEmails([PRIMARY, pending], verifiesByLink));

    await manageEmail('pending@example.com', 'Verify');
    const dialog = await query.dialog.wait('Verify your email');
    await click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(within(emailRow()).getByText('pending@example.com').parentElement).toHaveTextContent('Unverified');
  });

  it('sends the user to the identity provider for an address that matches an SSO connection, even when the instance verifies by link', async () => {
    const sso = fapiEmailAddress({
      id: 'idn_sso',
      email_address: 'alice@acme.co',
      matches_sso_connection: true,
    });
    const { clerk } = await renderSection(signedInWithEmails([PRIMARY, sso], verifiesByLink));
    const windowNavigate = vi.spyOn(clerk, '__internal_windowNavigate').mockImplementation(() => {});
    const prepare = holdRequests('post', '/v1/me/email_addresses/:id/prepare_verification');

    await manageEmail('alice@acme.co', 'Verify');
    const dialog = await query.dialog.wait('Verify your email');
    expect(dialog).toHaveTextContent('acme.co');
    expect(query.textbox.maybe('Verification code')).toBeNull();
    await click(within(dialog).getByRole('button', { name: 'Connect' }));

    await waitFor(() => expect(prepare.requests).toHaveLength(1));
    const body = new URLSearchParams(await prepare.requests[0]?.text());
    expect(body.get('strategy')).toBe('enterprise_sso');
    expect(body.get('redirect_url')).toBe(window.location.href);
    prepare.release();
    await waitFor(() => expect(windowNavigate).toHaveBeenCalledWith(new URL('https://idp.acme.co/sso')));
  });

  it('returns to the account page of the profile it is in after verifying through the identity provider', async () => {
    const sso = fapiEmailAddress({
      id: 'idn_sso',
      email_address: 'alice@acme.co',
      matches_sso_connection: true,
    });
    serveFapi(signedInWithEmails([PRIMARY, sso]));
    await renderWithClerk(
      <InRoutingScope path='/modal/user'>
        <UserProfileEmailSection />
      </InRoutingScope>,
    );
    const prepare = holdRequests('post', '/v1/me/email_addresses/:id/prepare_verification');

    await manageEmail('alice@acme.co', 'Verify');
    const dialog = await query.dialog.wait('Verify your email');
    await click(within(dialog).getByRole('button', { name: 'Connect' }));

    await waitFor(() => expect(prepare.requests).toHaveLength(1));
    const body = new URLSearchParams(await prepare.requests[0]?.text());
    const params = new URL(body.get('redirect_url') || '').searchParams;
    expect(params.get('l.modal.user')).toBe('');
    prepare.fail();
  });

  it('does not offer to add the username as an address', async () => {
    await renderSection(signedInWithEmails([], fapiEnvironment({ attributes: { username: { enabled: true } } })));

    await click(query.button('Add email'));
    await type('alicesmith', query.textbox('Email'));

    expect(query.button('Continue')).toBeDisabled();
  });

  it('is left out when the instance does not collect email addresses', async () => {
    await renderSection(
      signedInWithEmails(
        [],
        fapiEnvironment({
          attributes: { email_address: { enabled: false, used_for_first_factor: false, first_factors: [] } },
        }),
      ),
    );

    expect(query.group.maybe('Email')).toBeNull();
  });

  it('is left out when it is immutable and has nothing to list', async () => {
    await renderSection(
      signedInWithEmails([], fapiEnvironment({ attributes: { email_address: { enabled: true, immutable: true } } })),
    );

    expect(query.group.maybe('Email')).toBeNull();
  });

  it('lists addresses but does not let the user remove them when it is immutable', async () => {
    const secondary = fapiEmailAddress({
      id: 'idn_secondary',
      email_address: 'work@example.com',
      verification: VERIFIED,
    });
    await renderSection(
      signedInWithEmails(
        [PRIMARY, secondary],
        fapiEnvironment({ attributes: { email_address: { enabled: true, immutable: true } } }),
      ),
    );

    expect(emailsListed()).toEqual(['alice@example.com', 'work@example.com']);
    expect(query.button.maybe('Add email')).toBeNull();
    await click(within(emailRow()).getByRole('button', { name: 'Manage work@example.com' }));
    expect(query.menuitem('Set as primary')).toBeInTheDocument();
    expect(query.menuitem.maybe('Remove email')).toBeNull();
  });
});

describe('the email section for a user signed in through an enterprise connection', () => {
  function signedInThroughSso(connection: Partial<EnterpriseAccountConnectionJSON>): FakeFapiSeed {
    const user = fapiUser({
      id: 'user_1',
      email_addresses: [fapiEmailAddress({ id: 'idn_primary', email_address: 'alice@acme.co' })],
      enterprise_accounts: [
        fapiEnterpriseAccount({ id: 'eac_1', email_address: 'alice@acme.co' }, { name: 'Acme Corp', ...connection }),
      ],
    });
    return {
      environment: fapiEnvironment({
        user_settings: {
          enterprise_sso: { enabled: true, self_serve_sso: false, self_serve_directory_sync: false },
        },
      }),
      client: fapiClient([fapiSession({ id: 'sess_1', user })]),
    };
  }

  it('stops the user adding an address when the connection disables additional identifications', async () => {
    await renderSection(signedInThroughSso({ disable_additional_identifications: true }));

    expect(await query.text.wait('alice@acme.co')).toBeInTheDocument();
    expect(query.button.maybe('Add email')).toBeNull();
  });

  it('still lets the user add an address when the connection allows it', async () => {
    await renderSection(signedInThroughSso({ disable_additional_identifications: false }));

    expect(await query.button.wait('Add email')).toBeInTheDocument();
  });
});

describe('email reverification', () => {
  it('sets a verified address as primary without a challenge when none is required', async () => {
    const second = fapiEmailAddress({ id: 'idn_second', email_address: 'bob@example.com', verification: VERIFIED });
    const { fapi } = await renderSection(signedInWithEmails([PRIMARY, second]));

    await manageEmail('bob@example.com', 'Set as primary');

    await waitFor(() => expect(fapi.client.sessions[0]?.user?.primary_email_address_id).toBe('idn_second'));
    expect(query.dialog.maybe()).toBeNull();
  });

  it('verifies the session before setting an address as primary and returns focus to its menu', async () => {
    const second = fapiEmailAddress({ id: 'idn_second', email_address: 'bob@example.com', verification: VERIFIED });
    const { fapi } = await renderSection({
      ...signedInWithEmails([PRIMARY, second]),
      verification: { secrets: { password: 'hunter2' } },
    });
    demandReverificationOnce('/v1/me');

    await manageEmail('bob@example.com', 'Set as primary');
    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
    await waitFor(() => expect(query.menu.maybe.hidden()).toBeNull());
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();

    await waitFor(() => expect(fapi.client.sessions[0]?.user?.primary_email_address_id).toBe('idn_second'));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(within(emailRow()).getByRole('button', { name: 'Manage bob@example.com' })).toHaveFocus();
  });

  it('lets the user cancel verification quietly and retry the primary action', async () => {
    const second = fapiEmailAddress({ id: 'idn_second', email_address: 'bob@example.com', verification: VERIFIED });
    const { fapi } = await renderSection({
      ...signedInWithEmails([PRIMARY, second]),
      verification: { secrets: { password: 'hunter2' } },
    });
    demandReverificationOnce('/v1/me');

    await manageEmail('bob@example.com', 'Set as primary');
    await query.text.wait('Enter your current password to continue');
    const dialog = query.dialog();
    await click(within(dialog).getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user?.primary_email_address_id).toBe('idn_primary');
    expect(within(emailRow()).queryByRole('alert')).toBeNull();
    expect(within(emailRow()).getByRole('button', { name: 'Manage bob@example.com' })).toHaveFocus();

    await waitFor(() => expect(query.menu.maybe()).toBeNull());
    await manageEmail('bob@example.com', 'Set as primary');
    await waitFor(() => expect(fapi.client.sessions[0]?.user?.primary_email_address_id).toBe('idn_second'));
  });

  it('keeps the verification dialog open while retrying and reports an ordinary retry error', async () => {
    const second = fapiEmailAddress({ id: 'idn_second', email_address: 'bob@example.com', verification: VERIFIED });
    const { fapi } = await renderSection({
      ...signedInWithEmails([PRIMARY, second]),
      verification: { secrets: { password: 'hunter2' } },
    });
    demandReverificationOnce('/v1/me');

    await manageEmail('bob@example.com', 'Set as primary');
    await query.text.wait('Enter your current password to continue');
    const dialog = query.dialog();
    const replay = holdRequests('post', '/v1/me');
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();
    await waitFor(() => expect(replay.requests).toHaveLength(1));

    expect(within(dialog).queryByRole('button', { name: 'Close' })).toBeNull();
    await press.Escape();
    expect(dialog).toBeVisible();
    expect(fapi.client.sessions[0]?.user?.primary_email_address_id).toBe('idn_primary');

    replay.fail('action_blocked', 'Unable to set primary address.');
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await waitFor(() =>
      expect(within(emailRow()).getByRole('alert')).toHaveTextContent("This action couldn't be completed."),
    );
  });

  it('waits for a verification factor before opening the dialog', async () => {
    const second = fapiEmailAddress({ id: 'idn_second', email_address: 'bob@example.com', verification: VERIFIED });
    await renderSection({
      ...signedInWithEmails([PRIMARY, second]),
      verification: { secrets: { password: 'hunter2' } },
    });
    demandReverificationOnce('/v1/me');
    const start = holdRequests('post', '/v1/client/sessions/:id/verify');

    await manageEmail('bob@example.com', 'Set as primary');
    await waitFor(() => expect(start.requests).toHaveLength(1));
    expect(query.dialog.maybe()).toBeNull();

    start.release();
    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
  });

  it('focuses Close when the dialog opens on a verification that could not start', async () => {
    const second = fapiEmailAddress({ id: 'idn_second', email_address: 'bob@example.com', verification: VERIFIED });
    await renderSection({
      ...signedInWithEmails([PRIMARY, second]),
      verification: { secrets: { password: 'hunter2' } },
    });
    demandReverificationOnce('/v1/me');
    const start = holdRequests('post', '/v1/client/sessions/:id/verify');

    await manageEmail('bob@example.com', 'Set as primary');
    await waitFor(() => expect(start.requests).toHaveLength(1));
    start.fail('verification_failed', 'Unable to start verification.');

    const dialog = await query.dialog.wait();
    await waitFor(() => expect(within(dialog).getAllByRole('button', { name: 'Close' })[0]).toHaveFocus());
  });

  const challengedSeed = (environment = fapiEnvironment()): FakeFapiSeed => ({
    ...signedInWithEmails([], environment),
    verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
  });

  async function beginAdd(address = 'new@example.com') {
    await click(query.button('Add email'));
    await type(address, query.textbox('Email'));
    await click(query.button('Continue'));
  }

  it('confirms it is the user before an email address is added, then verifies its code', async () => {
    const { fapi } = await renderSection(challengedSeed());
    demandReverificationOnce('/v1/me/email_addresses');

    await beginAdd();

    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
    expect(fapi.client.sessions[0]?.user.email_addresses).toHaveLength(0);
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();
    await enterCode(VERIFICATION_CODE);

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(emailsListed()).toEqual(['new@example.com']);
  });
  it('focuses the session verification code before adding an email address', async () => {
    const { fapi } = await renderSection({
      ...signedInWithEmails([PRIMARY]),
      verification: {
        firstFactors: [
          { strategy: 'email_code', email_address_id: PRIMARY.id, safe_identifier: PRIMARY.email_address },
        ],
        secrets: { email_code: VERIFICATION_CODE },
      },
    });
    demandReverificationOnce('/v1/me/email_addresses');

    await beginAdd();
    const code = await query.textbox.wait('Verification code');
    await waitFor(() => expect(code).toHaveFocus());
    await waitFor(() => expect(fapi.verification.firstFactorVerification?.strategy).toBe('email_code'));
    await type(VERIFICATION_CODE);

    await query.dialog.wait('Verify your email');
    await enterCode(VERIFICATION_CODE);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(emailsListed()).toEqual(['alice@example.com', 'new@example.com']);
  });

  it('closes quietly when confirmation is dismissed and starts clean on reopen', async () => {
    const { fapi } = await renderSection(challengedSeed());
    demandReverificationOnce('/v1/me/email_addresses');

    await beginAdd();
    await screen.findByPlaceholderText('Enter your password');
    await press.Escape();

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.email_addresses).toHaveLength(0);
    await click(query.button('Add email'));
    expect(query.textbox('Email')).toHaveValue('');
    await type('retry@example.com', query.textbox('Email'));
    await click(query.button('Continue'));
    await enterCode(VERIFICATION_CODE);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(emailsListed()).toEqual(['retry@example.com']);
  });

  it('continues to the emailed link after confirming the session', async () => {
    const { fapi } = await renderSection(challengedSeed(verifiesByLink));
    const poll = holdRequests('get', '/v1/me/email_addresses/:id');
    demandReverificationOnce('/v1/me/email_addresses');

    await beginAdd();
    await type('hunter2\n', await screen.findByPlaceholderText('Enter your password'));
    const dialog = await query.dialog.wait('Verify your email');
    await waitFor(() => expect(dialog).toHaveTextContent('Open the link we sent to new@example.com'));
    expect(query.textbox.maybe('Verification code')).toBeNull();
    const added = fapi.client.sessions[0]?.user.email_addresses[0];
    if (!added) {
      throw new Error('Expected the new email address');
    }
    const pollsForAdded = () =>
      poll.requests.filter(request => new URL(request.url).pathname === `/v1/me/email_addresses/${added.id}`);
    await waitFor(() => expect(pollsForAdded()).toHaveLength(1));
    verifyEmailOutOfBand(fapi, added.id);
    poll.release();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(emailsListed()).toEqual(['new@example.com']);
  });

  it('keeps an initial create pending through duplicate submit and dismissal attempts', async () => {
    await renderSection(signedInWithEmails([]));
    const create = holdRequests('post', '/v1/me/email_addresses');

    await beginAdd();
    await waitFor(() => expect(create.requests).toHaveLength(1));
    expect(query.textbox('Email')).toHaveAttribute('aria-disabled', 'true');
    await press.Escape();
    await press.Enter();
    expect(query.dialog()).toBeInTheDocument();
    expect(create.requests).toHaveLength(1);

    create.release();
    await enterCode(VERIFICATION_CODE);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(emailsListed()).toEqual(['new@example.com']);
  });

  it('allows cancellation while the session challenge loads', async () => {
    const { fapi } = await renderSection(challengedSeed());
    const start = holdRequests('post', '/v1/client/sessions/sess_1/verify');
    demandReverificationOnce('/v1/me/email_addresses');

    await beginAdd();
    await waitFor(() => expect(start.requests).toHaveLength(1));
    await press.Escape();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.email_addresses).toHaveLength(0);
    start.release();
  });

  it('keeps the retried create locked and returns the email field error without a duplicate', async () => {
    const { fapi } = await renderSection(challengedSeed());
    const retry = holdRequests('post', '/v1/me/email_addresses');
    demandReverificationOnce('/v1/me/email_addresses');

    await beginAdd();
    await type('hunter2\n', await screen.findByPlaceholderText('Enter your password'));
    await waitFor(() => expect(retry.requests).toHaveLength(1));
    await press.Escape();
    await press.Enter();
    expect(query.dialog()).toBeInTheDocument();
    expect(retry.requests).toHaveLength(1);
    retry.fail('form_param_invalid', 'That email is taken.', 'email_address');

    const email = await query.textbox.wait('Email');
    expect(email).toHaveValue('new@example.com');
    await waitFor(() => expect(email).toHaveAccessibleDescription('That email is taken.'));
    expect(fapi.client.sessions[0]?.user.email_addresses).toHaveLength(0);
  });

  it('focuses the email field when returning to the form after verifying', async () => {
    await renderSection(challengedSeed());
    const retry = holdRequests('post', '/v1/me/email_addresses');
    demandReverificationOnce('/v1/me/email_addresses');

    await beginAdd();
    await type('hunter2\n', await screen.findByPlaceholderText('Enter your password'));
    await waitFor(() => expect(retry.requests).toHaveLength(1));
    retry.fail('form_param_invalid', 'That email is taken.', 'email_address');

    const email = await query.textbox.wait('Email');
    await waitFor(() => expect(email).toHaveFocus());
  });

  it('cancels an in-progress verification when the active session changes', async () => {
    const seed = challengedSeed();
    const { fapi, clerk } = await renderSection({
      ...seed,
      client: fapiClient([
        ...seed.client.sessions,
        fapiSession({ id: 'sess_2', user: fapiUser({ id: 'user_2', username: 'bob' }) }),
      ]),
    });
    demandReverificationOnce('/v1/me/email_addresses');

    await beginAdd();
    await screen.findByPlaceholderText('Enter your password');
    await act(() => clerk.setActive({ session: 'sess_2' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions.map(session => session.user.email_addresses)).toEqual([[], []]);
  });

  it('closes the host from the challenge error card', async () => {
    const { fapi } = await renderSection(challengedSeed());
    holdRequests('post', '/v1/client/sessions/sess_1/verify').fail('some_new_error', 'Nope');
    demandReverificationOnce('/v1/me/email_addresses');

    await beginAdd();
    expect(await query.text.wait('Something went wrong')).toBeVisible();
    const buttons = query.button.all('Close');
    const close = buttons.at(-1);
    if (!close) {
      throw new Error('Expected a close button');
    }
    await click(close);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user.email_addresses).toHaveLength(0);
  });
});

describe('Removing an address', () => {
  it('verifies the session when the removal demands it, then removes the address', async () => {
    const second = fapiEmailAddress({ id: 'idn_second', email_address: 'bob@example.com', verification: VERIFIED });
    await renderSection({
      ...signedInWithEmails([PRIMARY, second]),
      verification: { secrets: { password: 'hunter2' } },
    });
    demandReverificationOnce('/v1/me/email_addresses/idn_second');

    await manageEmail('bob@example.com', 'Remove email');
    const dialog = await query.alertdialog.wait('Remove email address?');
    await click(within(dialog).getByRole('button', { name: 'Remove' }));

    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
    await type('hunter2\n', query.labeled('Password'));

    await waitFor(() => expect(emailsListed()).toEqual(['alice@example.com']));
    expect(query.alertdialog.maybe()).toBeNull();
  });

  it('locks the section while a removal runs, and unlocks it when the removal fails with the error in the dialog', async () => {
    const second = fapiEmailAddress({ id: 'idn_second', email_address: 'bob@example.com', verification: VERIFIED });
    await renderSection(signedInWithEmails([PRIMARY, second]));
    const removal = holdRequests('post', '/v1/me/email_addresses/idn_second', { _method: 'DELETE' });
    const manageAlice = () => query.button.hidden('Manage alice@example.com');
    const addEmail = () => query.button.hidden('Add email');

    await manageEmail('bob@example.com', 'Remove email');
    const dialog = await query.alertdialog.wait('Remove email address?');
    await click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(removal.requests).toHaveLength(1));

    expect(manageAlice()).toHaveAttribute('aria-disabled', 'true');
    expect(addEmail()).toBeDisabled();

    removal.fail('last_identification', 'You cannot remove your last sign-in method.');
    await waitFor(() =>
      expect(within(dialog).getByRole('alert')).toHaveTextContent('You cannot remove your last sign-in method.'),
    );
    expect(dialog).toBeVisible();
    expect(manageAlice()).not.toHaveAttribute('aria-disabled', 'true');
    expect(addEmail()).toBeEnabled();
    expect(emailsListed(query.group.hidden('Email'))).toEqual(['alice@example.com', 'bob@example.com']);
  });
});
