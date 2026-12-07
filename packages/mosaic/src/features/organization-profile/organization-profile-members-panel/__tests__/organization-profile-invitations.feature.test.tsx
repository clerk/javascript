import type { OrganizationInvitationJSON, RoleJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { userEvent as browserEvent } from 'vitest/browser';

import { fapiUrl, holdRequests, serveFapi, worker } from '../../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnvironment,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { click, press, query, type } from '../../../../__tests__/testing';
import { MosaicLocalizationProvider, resolveLocalization } from '../../../../localization';
import { OrganizationProfileMembersPanel } from '../organization-profile-members-panel';

const organization = fapiOrganization({ id: 'org_invitations', name: 'Acme' });
const invitation: OrganizationInvitationJSON = {
  object: 'organization_invitation',
  id: 'orginv_ada',
  email_address: 'ada@example.com',
  organization_id: organization.id,
  public_metadata: {},
  status: 'pending',
  role: 'org:member',
  role_name: 'Member',
  created_at: 1_785_000_000_000,
  updated_at: 1_785_000_000_000,
};

function serve(permissions: string[]) {
  const membership = fapiMembership(organization, { permissions });
  const user = fapiUser({ id: 'user_invitations', organization_memberships: [membership] });
  return serveFapi({
    client: fapiClient([fapiSession({ id: 'sess_invitations', user, last_active_organization_id: organization.id })]),
    memberships: [membership],
    organizationInvitations: [invitation],
  });
}

describe('connected organization invitations', () => {
  it('shows members without requesting invitations for readers', async () => {
    serve(['org:sys_memberships:read']);
    const requests = holdRequests('get', '/v1/organizations/:organizationId/invitations');
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await query.tab.wait('Members')).toBeVisible();
    await waitFor(() => expect(query.text.maybe('Loading members')).toBeNull());
    expect(query.tab.maybe('Invitations')).toBeNull();
    expect(requests.requests).toHaveLength(0);
    requests.release();
  });

  it('hides the panel without read or manage permission', async () => {
    serve([]);
    const requests = holdRequests('get', '/v1/organizations/:organizationId/invitations');
    const { container } = await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(container).toBeEmptyDOMElement();
    expect(requests.requests).toHaveLength(0);
    requests.release();
  });

  it('shows both tabs when both permissions are present', async () => {
    serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await query.tab.wait('Members')).toBeVisible();
    expect(query.tab('Invitations')).toBeVisible();
    await click(query.tab('Invitations'));
    expect(await query.text.wait('ada@example.com')).toBeVisible();
  });

  it('loads pending invitations for managers without fetching members', async () => {
    serve(['org:sys_memberships:manage']);
    const requests = holdRequests('get', '/v1/organizations/:organizationId/invitations');
    const members = holdRequests('get', '/v1/organizations/:organizationId/memberships');
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    await waitFor(() => expect(requests.requests).toHaveLength(1));
    const url = new URL(requests.requests[0]?.url ?? '');
    expect(url.searchParams.get('limit')).toBe('10');
    expect(url.searchParams.getAll('status')).toEqual(['pending']);
    expect(members.requests).toHaveLength(0);
    requests.release();
    expect(await query.text.wait('ada@example.com')).toBeVisible();
    expect(query.searchbox.maybe('Search invitations')).toBeNull();
    expect(query.button.maybe('Invited')).toBeNull();
    members.release();
  });

  it('shows loading until the first page of invitations arrives', async () => {
    serve(['org:sys_memberships:manage']);
    const list = holdRequests('get', '/v1/organizations/:organizationId/invitations');
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const table = () => query.table('Invitations');

    expect(await query.status.wait()).toHaveTextContent('Loading invitations');
    expect(within(table()).getAllByRole('row')).toHaveLength(1);
    expect(within(table()).queryByRole('button')).toBeNull();
    expect(query.button('Invite')).toBeDisabled();
    list.release();
    expect(await query.text.wait('ada@example.com')).toBeVisible();
    expect(query.status()).toHaveTextContent('Invitations loaded');
    expect(query.button('Invite')).toBeVisible();
    expect(within(table()).getAllByRole('row')).toHaveLength(2);
  });

  it('shows a failed initial load and retries the invitation list', async () => {
    serve(['org:sys_memberships:manage']);
    const initial = holdRequests('get', '/v1/organizations/:organizationId/invitations');
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    await waitFor(() => expect(initial.requests).toHaveLength(1));
    initial.fail('network_error', 'Unavailable');
    expect(await screen.findByText('Unable to load invitations', {}, { timeout: 12_000 })).toBeVisible();
    serve(['org:sys_memberships:manage']);
    await click(query.button('Try again'));
    expect(await query.text.wait('ada@example.com')).toBeVisible();
  }, 20_000);

  it('revokes only after confirmation and restores focus after the final row', async () => {
    const fapi = serve(['org:sys_memberships:manage']);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await query.text.wait('ada@example.com')).toBeVisible();
    await click(query.button('Manage ada@example.com'));
    await click(query.menuitem('Revoke invitation'));
    expect(fapi.organizationInvitations[0]?.status).toBe('pending');
    await click(within(query.alertdialog()).getByRole('button', { name: 'Revoke invitation' }));
    await waitFor(() => expect(fapi.organizationInvitations[0]?.status).toBe('revoked'));
    expect(await query.text.wait('No pending invitations')).toBeVisible();
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    await waitFor(() => expect(query.group('Invitations')).toContainElement(document.activeElement));
  }, 20_000);

  it('keeps a failed revoke open for retry', async () => {
    const fapi = serve(['org:sys_memberships:manage']);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    await click(await query.button.wait('Manage ada@example.com'));
    await click(query.menuitem('Revoke invitation'));
    const revoke = holdRequests('post', '/v1/organizations/:organizationId/invitations/:invitationId/revoke');
    await click(within(query.alertdialog()).getByRole('button', { name: 'Revoke invitation' }));
    await waitFor(() => expect(revoke.requests).toHaveLength(1));
    revoke.fail('network_error', 'Unavailable');
    await waitFor(() =>
      expect(within(query.alertdialog()).getByRole('alert')).toHaveTextContent(
        'Unable to reach the server. Check your connection and try again.',
      ),
    );
    expect(fapi.organizationInvitations[0]?.status).toBe('pending');
    const retry = serve(['org:sys_memberships:manage']);
    await click(within(query.alertdialog()).getByRole('button', { name: 'Revoke invitation' }));
    await waitFor(() => expect(retry.organizationInvitations[0]?.status).toBe('revoked'));
  });

  it('keeps the dialog open with the server message when the invitation is no longer pending', async () => {
    const fapi = serve(['org:sys_memberships:manage']);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    await click(await query.button.wait('Manage ada@example.com'));
    await click(query.menuitem('Revoke invitation'));
    fapi.organizationInvitations = [{ ...invitation, status: 'accepted' }];
    await click(within(query.alertdialog()).getByRole('button', { name: 'Revoke invitation' }));
    await waitFor(() =>
      expect(within(query.alertdialog()).getByRole('alert')).toHaveTextContent('This invitation is no longer pending.'),
    );
    expect(fapi.organizationInvitations[0]?.status).toBe('accepted');
  });

  it('explains a revoke failure Clerk cannot describe with the revoke error', async () => {
    const fapi = serve(['org:sys_memberships:manage']);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    await click(await query.button.wait('Manage ada@example.com'));
    await click(query.menuitem('Revoke invitation'));
    worker.use(
      http.post(fapiUrl('/v1/organizations/:organizationId/invitations/:invitationId/revoke'), () =>
        HttpResponse.json({ errors: [] }, { status: 500 }),
      ),
    );

    await click(within(query.alertdialog()).getByRole('button', { name: 'Revoke invitation' }));

    await waitFor(() =>
      expect(within(query.alertdialog()).getByRole('alert')).toHaveTextContent(
        'Unable to revoke this invitation. Please try again.',
      ),
    );
    expect(fapi.organizationInvitations[0]?.status).toBe('pending');
  });

  it('sends one revoke request when confirm is pressed repeatedly', async () => {
    serve(['org:sys_memberships:manage']);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    await click(await query.button.wait('Manage ada@example.com'));
    await click(query.menuitem('Revoke invitation'));
    const revoke = holdRequests('post', '/v1/organizations/:organizationId/invitations/:invitationId/revoke');
    const confirm = within(query.alertdialog()).getByRole('button', { name: 'Revoke invitation' });
    await click(confirm);
    await waitFor(() => expect(revoke.requests).toHaveLength(1));
    confirm.click();
    confirm.click();
    revoke.release();
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(revoke.requests).toHaveLength(1);
  });

  it('replaces rows with the table error state and retries when refreshing after a revoke fails', async () => {
    const fapi = serve(['org:sys_memberships:manage']);
    const other = { ...invitation, id: 'orginv_other', email_address: 'other@example.com' };
    fapi.organizationInvitations.push(other);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    await click(await query.button.wait('Manage ada@example.com'));
    await click(query.menuitem('Revoke invitation'));
    const refresh = holdRequests('get', '/v1/organizations/:organizationId/invitations');
    await click(within(query.alertdialog()).getByRole('button', { name: 'Revoke invitation' }));
    await waitFor(() => expect(refresh.requests).toHaveLength(1));
    refresh.fail('network_error', 'Unavailable');
    await waitFor(() => expect(query.text('Unable to load invitations')).toBeVisible(), { timeout: 12_000 });
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(fapi.organizationInvitations.find(item => item.id === invitation.id)?.status).toBe('revoked');
    expect(query.text.maybe('other@example.com')).toBeNull();
    const table = within(query.table('Invitations'));
    expect(table.getByRole('alert')).toHaveTextContent('Unable to load invitations');
    const retry = serve(['org:sys_memberships:manage']);
    retry.organizationInvitations = [other];
    await click(table.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(query.text.maybe('Unable to load invitations')).toBeNull());
    expect(query.text('other@example.com')).toBeVisible();
    expect(query.text.maybe('ada@example.com')).toBeNull();
  }, 20_000);

  it('shows localized role names in invitation rows', async () => {
    const fapi = serve(['org:sys_memberships:manage']);
    fapi.organizationInvitations.push({
      ...invitation,
      id: 'orginv_admin',
      email_address: 'admin@example.com',
      role: 'org:admin',
      role_name: 'Admin',
    });
    await renderWithClerk(
      <MosaicLocalizationProvider
        value={resolveLocalization({ overrides: { roles: { 'org:admin': 'Administrateur', 'org:member': 'Membre' } } })}
      >
        <OrganizationProfileMembersPanel />
      </MosaicLocalizationProvider>,
    );
    expect(await query.cell.wait('Administrateur')).toBeVisible();
    const table = within(query.table('Invitations'));
    expect(table.getByRole('cell', { name: 'Membre' })).toBeVisible();
    expect(table.queryByRole('cell', { name: 'Admin' })).toBeNull();
  });

  it('shows the invitation role name for a custom role', async () => {
    const fapi = serve(['org:sys_memberships:manage']);
    fapi.organizationInvitations = [{ ...invitation, role: 'org:billing', role_name: 'Billing' }];
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await query.cell.wait('Billing')).toBeVisible();
  });

  it('returns to the previous page after revoking the last invitation on a later page', async () => {
    const fapi = serve(['org:sys_memberships:manage']);
    fapi.organizationInvitations = [
      ...Array.from({ length: 10 }, (_, index) => ({
        ...invitation,
        id: `orginv_${index}`,
        email_address: `user${index}@example.com`,
      })),
      invitation,
    ];
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await query.text.wait('user0@example.com')).toBeVisible();
    const nextPage = holdRequests('get', '/v1/organizations/:organizationId/invitations');
    await click(await query.button.wait('Next invitations page'));
    await waitFor(() => expect(nextPage.requests).toHaveLength(1));
    expect(query.text('user0@example.com')).toBeVisible();
    nextPage.release();
    await click(await query.button.wait('Manage ada@example.com'));
    await click(query.menuitem('Revoke invitation'));
    await click(within(query.alertdialog()).getByRole('button', { name: 'Revoke invitation' }));
    expect(await query.text.wait('user0@example.com')).toBeVisible();
    expect(query.text.maybe('ada@example.com')).toBeNull();
  });

  it('closes an obsolete revoke confirmation after switching sessions', async () => {
    const fapi = serve(['org:sys_memberships:manage']);
    const currentUser = fapi.client.sessions[0]?.user;
    if (!currentUser) {
      throw new Error('Expected a signed-in user');
    }
    fapi.client = fapiClient([
      ...fapi.client.sessions,
      fapiSession({ id: 'sess_second', user: currentUser, last_active_organization_id: organization.id }),
    ]);
    const { clerk } = await renderWithClerk(<OrganizationProfileMembersPanel />);
    await click(await query.button.wait('Manage ada@example.com'));
    await click(query.menuitem('Revoke invitation'));
    expect(await query.alertdialog.wait()).toBeInTheDocument();
    await act(() => clerk.setActive({ session: 'sess_second' }));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(fapi.organizationInvitations[0]?.status).toBe('pending');
  });

  it('replaces invitations and closes confirmation after switching organizations', async () => {
    const otherOrganization = fapiOrganization({ id: 'org_other', name: 'Other' });
    const firstMembership = fapiMembership(organization, { permissions: ['org:sys_memberships:manage'] });
    const secondMembership = fapiMembership(otherOrganization, { permissions: ['org:sys_memberships:manage'] });
    const user = fapiUser({
      id: 'user_invitations',
      organization_memberships: [firstMembership, secondMembership],
    });
    serveFapi({
      client: fapiClient([fapiSession({ id: 'sess_invitations', user, last_active_organization_id: organization.id })]),
      memberships: [firstMembership, secondMembership],
      organizationInvitations: [
        invitation,
        {
          ...invitation,
          id: 'orginv_other',
          organization_id: otherOrganization.id,
          email_address: 'other@example.com',
        },
      ],
    });
    const { clerk } = await renderWithClerk(<OrganizationProfileMembersPanel />);
    await click(await query.button.wait('Manage ada@example.com'));
    await click(query.menuitem('Revoke invitation'));
    expect(await query.alertdialog.wait()).toBeInTheDocument();
    await act(() => clerk.setActive({ organization: otherOrganization.id }));
    expect(await query.text.wait('other@example.com')).toBeVisible();
    expect(query.text.maybe('ada@example.com')).toBeNull();
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
  });

  it('ignores an old revoke completion after switching organizations', async () => {
    const otherOrganization = fapiOrganization({ id: 'org_other', name: 'Other' });
    const firstMembership = fapiMembership(organization, { permissions: ['org:sys_memberships:manage'] });
    const secondMembership = fapiMembership(otherOrganization, { permissions: ['org:sys_memberships:manage'] });
    const user = fapiUser({ id: 'user_invitations', organization_memberships: [firstMembership, secondMembership] });
    const fapi = serveFapi({
      client: fapiClient([fapiSession({ id: 'sess_invitations', user, last_active_organization_id: organization.id })]),
      memberships: [firstMembership, secondMembership],
      organizationInvitations: [
        invitation,
        {
          ...invitation,
          id: 'orginv_other',
          organization_id: otherOrganization.id,
          email_address: 'other@example.com',
        },
      ],
    });
    const { clerk } = await renderWithClerk(<OrganizationProfileMembersPanel />);
    await click(await query.button.wait('Manage ada@example.com'));
    await click(query.menuitem('Revoke invitation'));
    const revoke = holdRequests('post', '/v1/organizations/:organizationId/invitations/:invitationId/revoke');
    await click(within(query.alertdialog()).getByRole('button', { name: 'Revoke invitation' }));
    await waitFor(() => expect(revoke.requests).toHaveLength(1));
    await act(() => clerk.setActive({ organization: otherOrganization.id }));
    expect(await query.text.wait('other@example.com')).toBeVisible();
    revoke.release();
    await waitFor(() => expect(fapi.organizationInvitations[0]?.status).toBe('revoked'));
    expect(query.text('other@example.com')).toBeVisible();
    expect(query.alertdialog.maybe()).toBeNull();
    expect(query.text.maybe('ada@example.com')).toBeNull();
  });
});

const adminRole: RoleJSON = {
  object: 'role',
  id: 'role_admin',
  key: 'org:admin',
  name: 'Admin',
  description: '',
  permissions: [],
  created_at: 0,
  updated_at: 0,
};
const memberRole: RoleJSON = { ...adminRole, id: 'role_member', key: 'org:member', name: 'Member' };
const bob = fapiMembership(organization, {
  id: 'orgmem_bob',
  public_user_data: {
    user_id: 'user_bob',
    first_name: 'Bob',
    last_name: 'Smith',
    identifier: 'bob@example.com',
    image_url: '',
    has_image: false,
  },
});
const MANAGE = ['org:sys_memberships:read', 'org:sys_memberships:manage'];

function serveInvite({
  permissions = MANAGE,
  roles = [adminRole, memberRole],
  defaultRole = null,
  maxAllowedMemberships = 0,
}: {
  permissions?: string[];
  roles?: RoleJSON[];
  defaultRole?: string | null;
  maxAllowedMemberships?: number;
} = {}) {
  const org = { ...organization, max_allowed_memberships: maxAllowedMemberships };
  const membership = fapiMembership(org, { permissions });
  const user = fapiUser({ id: 'user_invitations', organization_memberships: [membership] });
  return serveFapi({
    environment: fapiEnvironment({
      organization_settings: {
        ...fapiEnvironment().organization_settings,
        domains: { enabled: false, enrollment_modes: [], default_role: defaultRole },
      },
    }),
    client: fapiClient([fapiSession({ id: 'sess_invitations', user, last_active_organization_id: org.id })]),
    memberships: [membership, { ...bob, organization: org }],
    organizationInvitations: [invitation],
    roles,
  });
}

async function openInviteDialog() {
  await click(await query.tab.wait('Invitations'));
  expect(await query.text.wait('ada@example.com')).toBeVisible();
  const invite = await query.button.wait('Invite');
  await waitFor(() => expect(invite).not.toHaveAttribute('aria-disabled', 'true'));
  await click(invite);
  const dialog = within(await query.dialog.wait('Invite members'));
  return { dialog };
}

async function addEmails(dialog: ReturnType<typeof within>, ...emailAddresses: string[]) {
  await type(`${emailAddresses.join(',')}\n`, dialog.getByRole('textbox', { name: 'Email' }));
}

describe('inviting members', () => {
  it('invites members from the Invitations tab with a role chosen from the keyboard', async () => {
    const fapi = serveInvite();
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    await addEmails(dialog, 'grace@example.com', 'linus@example.com');
    const send = dialog.getByRole('button', { name: 'Send invites' });
    expect(send).toHaveAttribute('aria-disabled', 'true');

    dialog.getByRole('combobox', { name: /Role/ }).focus();
    await press.ArrowDown();
    const admin = await query.option.wait('Admin');
    await waitFor(() => expect(admin).toHaveFocus());
    await press.ArrowDown();
    await waitFor(() => expect(query.option('Member')).toHaveFocus());
    await press.Enter();
    await waitFor(() => expect(dialog.getByRole('combobox', { name: /Role/ })).toHaveTextContent('Member'));

    const bulk = holdRequests('post', '/v1/organizations/:organizationId/invitations/bulk');
    await click(send);
    await waitFor(() => expect(bulk.requests).toHaveLength(1));
    const body = new URLSearchParams(await bulk.requests[0]?.text());
    expect(body.getAll('email_address')).toEqual(['grace@example.com', 'linus@example.com']);
    expect(body.get('role')).toBe('org:member');
    expect(body.has('notify')).toBe(false);
    bulk.release();

    await waitFor(() => expect(query.heading('Invitations sent')).toBeVisible());
    await waitFor(() => expect(query.dialog.maybe('Invite members')).toBeNull());
    const table = within(query.table('Invitations'));
    expect(await table.findByText('grace@example.com')).toBeVisible();
    expect(table.getByText('linus@example.com')).toBeVisible();
    expect(
      fapi.organizationInvitations
        .filter(item => item.status === 'pending')
        .map(item => [item.email_address, item.role]),
    ).toEqual([
      ['grace@example.com', 'org:member'],
      ['linus@example.com', 'org:member'],
      ['ada@example.com', 'org:member'],
    ]);
    await waitFor(() => expect(query.button('Invite')).toHaveFocus());
  });

  it.each([
    ['the organization default role', { defaultRole: 'org:admin' }, 'Admin'],
    ['the only role', { roles: [memberRole] }, 'Member'],
  ])('starts with %s', async (_, options, label) => {
    serveInvite(options);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    expect(dialog.getByRole('combobox', { name: /Role/ })).toHaveTextContent(label);
    await addEmails(dialog, 'grace@example.com');
    expect(dialog.getByRole('button', { name: 'Send invites' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('sends a valid address still in the input with the selected role', async () => {
    const fapi = serveInvite({ defaultRole: 'org:member' });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    await click(dialog.getByRole('combobox', { name: /Role/ }));
    await click(await query.option.wait('Admin'));
    await type('grace@example.com', dialog.getByRole('textbox', { name: 'Email' }));
    const send = dialog.getByRole('button', { name: 'Send invites' });
    expect(send).not.toHaveAttribute('aria-disabled', 'true');

    const bulk = holdRequests('post', '/v1/organizations/:organizationId/invitations/bulk');
    await click(send);
    await waitFor(() => expect(bulk.requests).toHaveLength(1));
    const body = new URLSearchParams(await bulk.requests[0]?.text());
    expect(body.getAll('email_address')).toEqual(['grace@example.com']);
    expect(body.get('role')).toBe('org:admin');
    bulk.release();
    await waitFor(() => expect(query.heading('Invitation sent')).toBeVisible());
    expect(fapi.organizationInvitations.filter(item => item.status === 'pending')).toHaveLength(2);
  });

  it.each([
    ['on its own', []],
    ['beside a valid address', ['linus@example.com']],
  ])('keeps Send unavailable for an invalid address still in the input %s', async (_, tags) => {
    serveInvite({ defaultRole: 'org:member' });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    if (tags.length > 0) {
      await addEmails(dialog, ...tags);
    }
    const bulk = holdRequests('post', '/v1/organizations/:organizationId/invitations/bulk');
    await type('grace@example', dialog.getByRole('textbox', { name: 'Email' }));
    const send = dialog.getByRole('button', { name: 'Send invites' });
    expect(send).toHaveAttribute('aria-disabled', 'true');
    await click(send);
    expect(bulk.requests).toHaveLength(0);
    bulk.release();
  });

  it.each([
    ['a new address', 'grace@example.com', ['linus@example.com', 'grace@example.com']],
    ['an address already added', 'linus@example.com', ['linus@example.com']],
  ])('sends added addresses and %s still in the input once each', async (_, draft, expected) => {
    serveInvite({ defaultRole: 'org:member' });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    await addEmails(dialog, 'linus@example.com');
    await type(draft, dialog.getByRole('textbox', { name: 'Email' }));
    const bulk = holdRequests('post', '/v1/organizations/:organizationId/invitations/bulk');
    await click(dialog.getByRole('button', { name: 'Send invites' }));
    await waitFor(() => expect(bulk.requests).toHaveLength(1));
    const body = new URLSearchParams(await bulk.requests[0]?.text());
    expect(body.getAll('email_address')).toEqual(expected);
    bulk.release();
  });

  it('does not keep a typed address available after closing and reopening', async () => {
    serveInvite({ defaultRole: 'org:member' });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    await type('grace@example.com', dialog.getByRole('textbox', { name: 'Email' }));
    await press.Escape();
    await waitFor(() => expect(query.dialog.maybe('Invite members')).toBeNull());

    await click(query.button('Invite'));
    const reopened = within(await query.dialog.wait('Invite members'));
    expect(reopened.getByRole('textbox', { name: 'Email' })).toHaveValue('');
    expect(reopened.getByRole('button', { name: 'Send invites' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('ignores a default role that is not in the role list', async () => {
    serveInvite({ defaultRole: 'org:missing' });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    expect(dialog.getByRole('combobox', { name: /Role/ })).toHaveTextContent('Select a role');
  });

  it('lists localized role names and falls back to the server name for custom roles', async () => {
    serveInvite({ roles: [adminRole, { ...adminRole, id: 'role_billing', key: 'org:billing', name: 'Billing' }] });
    await renderWithClerk(
      <MosaicLocalizationProvider
        value={resolveLocalization({ overrides: { roles: { 'org:admin': 'Administrateur' } } })}
      >
        <OrganizationProfileMembersPanel />
      </MosaicLocalizationProvider>,
    );
    const { dialog } = await openInviteDialog();
    await click(dialog.getByRole('combobox', { name: /Role/ }));
    expect(await query.option.wait('Administrateur')).toBeVisible();
    expect(query.option('Billing')).toBeVisible();
    expect(query.option.maybe('Admin')).toBeNull();
  });

  it('keeps the default role and locks the picker during a role set migration', async () => {
    const fapi = serveInvite({ defaultRole: 'org:member' });
    fapi.hasRoleSetMigration = true;
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    const picker = dialog.getByRole('combobox', { name: /Role/ });
    expect(picker).toHaveTextContent('Member');
    expect(picker).toHaveAttribute('data-disabled');
    await addEmails(dialog, 'grace@example.com');
    await click(dialog.getByRole('button', { name: 'Send invites' }));
    await waitFor(() =>
      expect(fapi.organizationInvitations.find(item => item.email_address === 'grace@example.com')?.role).toBe(
        'org:member',
      ),
    );
  });

  it('offers Invite on every tab to managers', async () => {
    const fapi = serveInvite();
    fapi.environment = fapiEnvironment({
      organization_settings: {
        ...fapiEnvironment().organization_settings,
        domains: { enabled: true, enrollment_modes: [], default_role: null },
      },
    });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    for (const tab of ['Members', 'Invitations', 'Requests']) {
      await click(await query.tab.wait(tab));
      await waitFor(() => expect(within(query.tabpanel()).getByRole('button', { name: 'Invite' })).toBeEnabled());
    }
  });

  it('does not offer Invite without the manage permission', async () => {
    serveInvite({ permissions: ['org:sys_memberships:read'] });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await query.text.wait('Bob Smith')).toBeVisible();
    expect(query.button.maybe('Invite')).toBeNull();
  });

  it('offers Invite as unavailable until roles load', async () => {
    serveInvite({ permissions: ['org:sys_memberships:manage'] });
    const roles = holdRequests('get', '/v1/organizations/:organizationId/roles');
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await query.text.wait('ada@example.com')).toBeVisible();
    await waitFor(() => expect(roles.requests).toHaveLength(1));
    const invite = query.button('Invite');
    expect(invite).toHaveAttribute('aria-disabled', 'true');
    await click(invite);
    expect(query.dialog.maybe('Invite members')).toBeNull();
    roles.release();
    await waitFor(() => expect(query.button('Invite')).not.toHaveAttribute('aria-disabled'));
    await click(query.button('Invite'));
    expect(await query.dialog.wait('Invite members')).toBeVisible();
  });

  it('keeps Invite unavailable when roles fail to load', async () => {
    serveInvite();
    const roles = holdRequests('get', '/v1/organizations/:organizationId/roles');
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    await waitFor(() => expect(roles.requests).toHaveLength(1));
    roles.fail('network_error', 'Unavailable');
    await click(await query.tab.wait('Invitations'));
    expect(await query.text.wait('ada@example.com')).toBeVisible();
    await waitFor(() => expect(query.button.maybe('Manage ada@example.com')).toBeVisible());
    expect(query.button('Invite')).toHaveAttribute('aria-disabled', 'true');
  });

  it('replaces a pending invitation for the same address', async () => {
    const fapi = serveInvite({ defaultRole: 'org:admin' });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    await addEmails(dialog, 'ada@example.com');
    await click(dialog.getByRole('button', { name: 'Send invites' }));
    await waitFor(() => expect(query.heading('Invitation sent')).toBeVisible());
    expect(fapi.organizationInvitations.map(item => [item.email_address, item.status, item.role])).toEqual([
      ['ada@example.com', 'pending', 'org:admin'],
      ['ada@example.com', 'revoked', 'org:member'],
    ]);
    const table = within(query.table('Invitations'));
    await waitFor(() => expect(table.getByRole('cell', { name: 'Admin' })).toBeVisible());
    expect(table.getAllByText('ada@example.com')).toHaveLength(1);
  });

  it.each([
    [
      'an existing member',
      'bob@example.com',
      'Some of these email addresses already belong to members of this organization.',
    ],
    ['an address the server cannot parse', 'grace@@example.com', 'Email address must be a valid email address.'],
  ])('keeps the dialog open and marks %s as rejected', async (_, rejected, message) => {
    const fapi = serveInvite({ defaultRole: 'org:member' });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    await addEmails(dialog, 'linus@example.com', rejected);
    const send = dialog.getByRole('button', { name: 'Send invites' });
    await click(send);
    await waitFor(() => expect(dialog.getByRole('alert')).toHaveTextContent(message));
    const tags = dialog.getAllByRole('listitem');
    expect(tags.find(tag => tag.textContent === rejected)).toHaveAttribute('data-invalid');
    expect(tags.find(tag => tag.textContent === 'linus@example.com')).not.toHaveAttribute('data-invalid');
    expect(send).toHaveAttribute('aria-disabled', 'true');
    expect(fapi.organizationInvitations).toHaveLength(1);

    await click(dialog.getByRole('button', { name: `Remove ${rejected}` }));
    await click(send);
    await waitFor(() => expect(fapi.organizationInvitations).toHaveLength(2));
    expect(fapi.organizationInvitations[0]?.email_address).toBe('linus@example.com');
  });

  it.each([
    [
      'the membership quota is reached',
      (fapi: ReturnType<typeof serveInvite>) => fapi,
      { maxAllowedMemberships: 3 },
      'You have reached your limit of organization memberships, including outstanding invitations.',
    ],
    [
      'the selected role was deleted',
      (fapi: ReturnType<typeof serveInvite>) => {
        fapi.roles = [adminRole];
        return fapi;
      },
      {},
      'This role is no longer available.',
    ],
    [
      'the manage permission was removed',
      (fapi: ReturnType<typeof serveInvite>) => {
        const session = fapi.client.sessions[0];
        const membership = session?.user.organization_memberships?.[0];
        if (!session || !membership) {
          throw new Error('Expected a signed-in member');
        }
        fapi.client = fapiClient([
          { ...session, user: { ...session.user, organization_memberships: [{ ...membership, permissions: [] }] } },
        ]);
        return fapi;
      },
      {},
      'You do not have permission to perform this action.',
    ],
  ])('shows the server error in the dialog when %s', async (_, change, options, message) => {
    const fapi = serveInvite({ defaultRole: 'org:member', ...options });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    change(fapi);
    await addEmails(dialog, 'grace@example.com', 'linus@example.com');
    await click(dialog.getByRole('button', { name: 'Send invites' }));
    await waitFor(() => expect(dialog.getByRole('alert')).toHaveTextContent(message));
    expect(fapi.organizationInvitations).toHaveLength(1);
    expect(dialog.getAllByRole('listitem').some(tag => tag.hasAttribute('data-invalid'))).toBe(false);
    expect(query.heading.maybe('Invitations sent')).toBeNull();
  });

  it('sends one request and stays open while the invite is pending', async () => {
    serveInvite({ defaultRole: 'org:member' });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    await addEmails(dialog, 'grace@example.com');
    const bulk = holdRequests('post', '/v1/organizations/:organizationId/invitations/bulk');
    const send = dialog.getByRole('button', { name: 'Send invites' });
    await click(send);
    await waitFor(() => expect(bulk.requests).toHaveLength(1));
    send.click();
    await press.Escape();
    expect(query.dialog('Invite members')).toBeVisible();
    bulk.release();
    await waitFor(() => expect(query.dialog.maybe('Invite members')).toBeNull());
    expect(bulk.requests).toHaveLength(1);
  });

  it('keeps focus on the email field while the invite is pending', async () => {
    serveInvite({ defaultRole: 'org:member' });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    await addEmails(dialog, 'grace@example.com');
    const email = dialog.getByRole('textbox', { name: 'Email' });
    await waitFor(() =>
      expect(dialog.getByRole('button', { name: 'Send invites' })).not.toHaveAttribute('aria-disabled', 'true'),
    );
    const bulk = holdRequests('post', '/v1/organizations/:organizationId/invitations/bulk');
    await browserEvent.keyboard('{Enter}');
    await waitFor(() => expect(bulk.requests).toHaveLength(1));
    try {
      await waitFor(() => expect(email.closest('[data-disabled]')).not.toBeNull());
      expect(email).toHaveFocus();
    } finally {
      bulk.release();
    }
    await waitFor(() => expect(query.dialog.maybe('Invite members')).toBeNull());
  });

  it('clears the draft, rejected addresses and error after closing and reopening', async () => {
    serveInvite({ defaultRole: 'org:member' });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const first = await openInviteDialog();
    await addEmails(first.dialog, 'bob@example.com');
    await click(first.dialog.getByRole('combobox', { name: /Role/ }));
    await click(await query.option.wait('Admin'));
    await click(first.dialog.getByRole('button', { name: 'Send invites' }));
    await waitFor(() =>
      expect(first.dialog.getByRole('alert')).toHaveTextContent(
        'Some of these email addresses already belong to members of this organization.',
      ),
    );
    await click(first.dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(query.dialog.maybe('Invite members')).toBeNull());

    await click(query.button('Invite'));
    const dialog = within(await query.dialog.wait('Invite members'));
    expect(dialog.queryAllByRole('listitem')).toHaveLength(0);
    expect(dialog.getByRole('alert')).toHaveTextContent('');
    expect(dialog.getByRole('combobox', { name: /Role/ })).toHaveTextContent('Member');
    await addEmails(dialog, 'bob@example.com');
    expect(dialog.getByRole('listitem')).not.toHaveAttribute('data-invalid');
  });

  it('drops the success toast after the panel unmounts during an invite', async () => {
    const fapi = serveInvite({ defaultRole: 'org:member' });
    const { clerk, rerender } = await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    const activeOrganization = clerk.organization;
    if (!activeOrganization) {
      throw new Error('Expected an active organization');
    }
    const inviteMembers = vi.spyOn(activeOrganization, 'inviteMembers');
    await addEmails(dialog, 'grace@example.com');
    const bulk = holdRequests('post', '/v1/organizations/:organizationId/invitations/bulk');
    await click(dialog.getByRole('button', { name: 'Send invites' }));
    await waitFor(() => expect(bulk.requests).toHaveLength(1));

    expect(inviteMembers).toHaveBeenCalledOnce();
    const submission = inviteMembers.mock.results[0];
    if (!submission || submission.type !== 'return') {
      throw new Error('Expected an invitation submission promise');
    }

    await rerender(<div>Members panel closed</div>);
    expect(query.text('Members panel closed')).toBeVisible();
    await act(async () => {
      bulk.release();
      await submission.value;
    });

    expect(fapi.organizationInvitations.some(item => item.email_address === 'grace@example.com')).toBe(true);
    expect(query.heading.maybe('Invitation sent')).toBeNull();
    expect(query.dialog.maybe('Invite members')).toBeNull();
  });

  it.each(['session', 'organization'] as const)(
    'drops the success toast after switching %s while the list revalidates',
    async identity => {
      const fapi = serveInvite({ defaultRole: 'org:member' });
      const currentUser = fapi.client.sessions[0]?.user;
      if (!currentUser) {
        throw new Error('Expected a signed-in user');
      }
      const otherOrganization = fapiOrganization({ id: 'org_other', name: 'Other' });
      const otherMembership = fapiMembership(otherOrganization, { permissions: MANAGE });
      const sessionUser = {
        ...currentUser,
        organization_memberships: [...(currentUser.organization_memberships ?? []), otherMembership],
      };
      fapi.memberships.push(otherMembership);
      fapi.client = fapiClient([
        fapiSession({ id: 'sess_invitations', user: sessionUser, last_active_organization_id: organization.id }),
        fapiSession({ id: 'sess_second', user: sessionUser, last_active_organization_id: organization.id }),
      ]);
      const { clerk } = await renderWithClerk(<OrganizationProfileMembersPanel />);
      const { dialog } = await openInviteDialog();
      const activeOrganization = clerk.organization;
      if (!activeOrganization) {
        throw new Error('Expected an active organization');
      }
      const getInvitations = vi.spyOn(activeOrganization, 'getInvitations');
      await addEmails(dialog, 'grace@example.com');
      const refresh = holdRequests('get', '/v1/organizations/:organizationId/invitations');
      await click(dialog.getByRole('button', { name: 'Send invites' }));
      await waitFor(() => expect(refresh.requests).toHaveLength(1));
      expect(fapi.organizationInvitations.some(item => item.email_address === 'grace@example.com')).toBe(true);
      expect(query.dialog('Invite members')).toBeVisible();
      expect(getInvitations).toHaveBeenCalledOnce();
      const revalidation = getInvitations.mock.results[0];
      if (!revalidation || revalidation.type !== 'return') {
        throw new Error('Expected an invitation revalidation promise');
      }

      await act(() =>
        clerk.setActive(identity === 'session' ? { session: 'sess_second' } : { organization: otherOrganization.id }),
      );
      expect(identity === 'session' ? clerk.session?.id : clerk.organization?.id).toBe(
        identity === 'session' ? 'sess_second' : otherOrganization.id,
      );
      await waitFor(() => expect(query.dialog.maybe('Invite members')).toBeNull());
      await act(async () => {
        refresh.release();
        await revalidation.value;
      });

      expect(query.heading.maybe('Invitation sent')).toBeNull();
      expect(query.dialog.maybe('Invite members')).toBeNull();
    },
  );

  it.each([
    [
      'switching organizations',
      async (clerk: Awaited<ReturnType<typeof renderWithClerk>>['clerk']) => {
        await clerk.setActive({ organization: 'org_other' });
      },
      2,
    ],
    [
      'switching sessions',
      async (clerk: Awaited<ReturnType<typeof renderWithClerk>>['clerk']) => {
        await clerk.setActive({ session: 'sess_second' });
      },
      2,
    ],
    [
      'signing out',
      async (clerk: Awaited<ReturnType<typeof renderWithClerk>>['clerk']) => {
        await clerk.signOut();
      },
      1,
    ],
  ])('drops a held invite after %s', async (_, change, invitationCount) => {
    const otherOrganization = fapiOrganization({ id: 'org_other', name: 'Other' });
    const firstMembership = fapiMembership(organization, { permissions: MANAGE });
    const secondMembership = fapiMembership(otherOrganization, { permissions: MANAGE });
    const user = fapiUser({ id: 'user_invitations', organization_memberships: [firstMembership, secondMembership] });
    const fapi = serveFapi({
      environment: fapiEnvironment({
        organization_settings: {
          ...fapiEnvironment().organization_settings,
          domains: { enabled: false, enrollment_modes: [], default_role: 'org:member' },
        },
      }),
      client: fapiClient([
        fapiSession({ id: 'sess_invitations', user, last_active_organization_id: organization.id }),
        fapiSession({ id: 'sess_second', user, last_active_organization_id: organization.id }),
      ]),
      memberships: [firstMembership, secondMembership],
      organizationInvitations: [invitation],
      roles: [adminRole, memberRole],
    });
    const { clerk } = await renderWithClerk(<OrganizationProfileMembersPanel />);
    const { dialog } = await openInviteDialog();
    await addEmails(dialog, 'grace@example.com');
    const bulk = holdRequests('post', '/v1/organizations/:organizationId/invitations/bulk');
    await click(dialog.getByRole('button', { name: 'Send invites' }));
    await waitFor(() => expect(bulk.requests).toHaveLength(1));
    await act(() => change(clerk));
    await waitFor(() => expect(query.dialog.maybe('Invite members')).toBeNull());
    bulk.release();
    await waitFor(() => expect(fapi.organizationInvitations).toHaveLength(invitationCount));
    await act(() => new Promise(resolve => setTimeout(resolve, 300)));
    expect(query.heading.maybe('Invitation sent')).toBeNull();
    expect(query.dialog.maybe('Invite members')).toBeNull();
  });
});
