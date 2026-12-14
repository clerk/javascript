import { __createClerkTestQueryClient } from '@clerk/shared/react';
import type { RoleJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { fapiUrl, holdRequests, reseedFapi, serveFapi, worker } from '../../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../../__tests__/feature/fapi';
import { openMenu } from '../../../../__tests__/feature/menu';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { MosaicLocalizationContext, resolveLocalization } from '../../../../localization';
import { OrganizationProfileMembersPanel } from '../organization-profile-members-panel';

const organization = fapiOrganization({ id: 'org_1', name: 'Acme' });
const bob = fapiMembership(organization, {
  id: 'orgmem_bob',
  public_user_data: {
    user_id: 'user_2',
    first_name: 'Bob',
    last_name: 'Smith',
    identifier: 'bob@example.com',
    image_url: '',
    has_image: false,
  },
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
const manage = ['org:sys_memberships:read', 'org:sys_memberships:manage'];

function serve(permissions: string[] = ['org:sys_memberships:read'], setup = serveFapi) {
  const currentMembership = fapiMembership(organization, { permissions });
  const alice = fapiUser({ id: 'user_1', organization_memberships: [currentMembership] });
  return setup({
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: organization.id })]),
    memberships: { user_1: [currentMembership], user_2: [bob] },
    roles: [adminRole, memberRole],
  });
}

describe('OrganizationProfileMembersPanel', () => {
  it('shows active organization members from Clerk', async () => {
    serve();

    await renderWithClerk(<OrganizationProfileMembersPanel />);

    expect(await screen.findByText('Bob Smith')).toBeVisible();
    expect(screen.getByText('bob@example.com')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Manage Bob Smith' })).toBeNull();
  });

  it('shows loading until the first page of members arrives', async () => {
    serve();
    const list = holdRequests('get', '/v1/organizations/:organizationId/memberships');
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const table = () => screen.getByRole('table', { name: 'Members' });

    expect(await screen.findByRole('status')).toHaveTextContent('Loading members');
    expect(within(table()).getAllByRole('row')).toHaveLength(1);
    expect(within(table()).queryByRole('button')).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Search members' })).toBeDisabled();
    list.release();
    expect(await screen.findByText('Bob Smith')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Members loaded');
    expect(screen.getByRole('searchbox', { name: 'Search members' })).toBeVisible();
    expect(within(table()).getAllByRole('row')).toHaveLength(3);
  });

  it('loads roles for a member who can only read members', async () => {
    const fapi = serve();
    fapi.hasRoleSetMigration = true;

    await renderWithClerk(<OrganizationProfileMembersPanel />);

    expect(await screen.findByText(/role migration is in progress/)).toBeVisible();
    expect(screen.getByText('Bob Smith')).toBeVisible();
    expect(screen.queryByRole('combobox', { name: /^Change role for Bob Smith/ })).toBeNull();
  });

  it('does not fetch or show the list without read permission', async () => {
    serve([]);
    const request = holdRequests('get', '/v1/organizations/:organizationId/memberships');
    const roles = holdRequests('get', '/v1/organizations/:organizationId/roles');
    const { container } = await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(container).toBeEmptyDOMElement();
    expect(request.requests).toHaveLength(0);
    expect(roles.requests).toHaveLength(0);
    request.release();
    roles.release();
  });

  it('loads members with an empty search and restores them after clearing a search', async () => {
    serve();
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await screen.findByText('Bob Smith')).toBeVisible();

    const user = userEvent.setup();
    await user.type(screen.getByRole('searchbox', { name: 'Search members' }), 'Nobody');
    expect(await screen.findByText('No members found')).toBeVisible();
    expect(screen.queryByText('Bob Smith')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(await screen.findByText('Bob Smith')).toBeVisible();
    expect(screen.getByRole('searchbox', { name: 'Search members' })).toHaveValue('');
    expect(screen.queryByText('Unable to load members')).toBeNull();
  });

  it('searches after the input settles and keeps rows while a new page loads', async () => {
    serve();
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await screen.findByText('Bob Smith')).toBeVisible();
    const user = userEvent.setup();
    const request = holdRequests('get', '/v1/organizations/:organizationId/memberships');
    await user.type(screen.getByRole('searchbox', { name: 'Search members' }), ' Smith ');
    expect(screen.getByText('Bob Smith')).toBeVisible();
    await waitFor(() => expect(request.requests).toHaveLength(1));
    expect(new URL(request.requests[0]?.url ?? '').searchParams.get('query')).toBe('Smith');
    expect(screen.getByText('Bob Smith')).toBeVisible();
    request.release();
    expect(await screen.findByText('Bob Smith')).toBeVisible();
  });

  it('changes a member role and removes the member after confirmation', async () => {
    const fapi = serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('combobox', { name: /^Change role for Bob Smith/ }));
    const members = holdRequests('get', '/v1/organizations/:organizationId/memberships');
    await user.click(await screen.findByRole('option', { name: 'Admin' }));
    await waitFor(() => expect(fapi.memberships.find(item => item.id === bob.id)?.role).toBe('org:admin'));
    await waitFor(() => expect(members.requests).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Manage Bob Smith' })).toBeDisabled();
    members.release();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Manage Bob Smith' })).toBeEnabled());
    await openMenu(user, screen.getByRole('button', { name: 'Manage Bob Smith' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove from organization' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Remove Bob Smith?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove from organization' }));
    await waitFor(() => expect(fapi.memberships.some(item => item.id === bob.id)).toBe(false));
    await waitFor(() => expect(screen.queryByText('Bob Smith')).toBeNull());
  });

  it('explains a removal failure Clerk cannot describe with the remove error', async () => {
    const fapi = serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const user = userEvent.setup();
    await openMenu(user, await screen.findByRole('button', { name: 'Manage Bob Smith' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove from organization' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Remove Bob Smith?' });
    worker.use(
      http.post(fapiUrl('/v1/organizations/:organizationId/memberships/:userId'), () =>
        HttpResponse.json({ errors: [] }, { status: 500 }),
      ),
    );

    await user.click(within(dialog).getByRole('button', { name: 'Remove from organization' }));

    await waitFor(() =>
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Unable to remove this member. Please try again.'),
    );
    expect(fapi.memberships.some(item => item.id === bob.id)).toBe(true);
  });

  it('keeps members visible without a roles notice when roles fail', async () => {
    serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    const roles = holdRequests('get', '/v1/organizations/:organizationId/roles');
    const { clerk, rerender } = await renderWithClerk(<div />);
    const activeOrganization = clerk.organization;
    if (!activeOrganization) {
      throw new Error('Expected an active organization');
    }
    const getRoles = vi.spyOn(activeOrganization, 'getRoles');
    rerender(<OrganizationProfileMembersPanel />);
    await waitFor(() => expect(roles.requests).toHaveLength(1));
    roles.fail({ status: 400, code: 'roles_unavailable', longMessage: 'Roles unavailable' });
    await act(async () => {
      await expect(getRoles.mock.results[0]?.value).rejects.toThrow();
    });
    expect(await screen.findByText('Bob Smith')).toBeVisible();
    expect(screen.queryByRole('combobox', { name: /^Change role for Bob Smith/ })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(getRoles).toHaveBeenCalledTimes(1);
  });

  it('warns about role migration while retaining removal', async () => {
    const fapi = serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    fapi.hasRoleSetMigration = true;
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const migration = await screen.findByText(/role migration is in progress/);
    expect(migration.closest('[role="status"]')).toHaveAttribute('data-color', 'warning');
    expect(screen.queryByRole('combobox', { name: /^Change role for Bob Smith/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Manage Bob Smith' })).toBeVisible();
  });

  it('keeps cached roles after switching sessions in the same organization', async () => {
    const fapi = serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    const currentUser = fapi.client.sessions[0]?.user;
    if (!currentUser) {
      throw new Error('Expected a signed-in user');
    }
    fapi.client = fapiClient([
      ...fapi.client.sessions,
      fapiSession({ id: 'sess_2', user: currentUser, last_active_organization_id: organization.id }),
    ]);
    fapi.hasRoleSetMigration = true;
    const { clerk } = await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await screen.findByText(/role migration is in progress/)).toBeVisible();

    const roles = holdRequests('get', '/v1/organizations/:organizationId/roles');
    fapi.hasRoleSetMigration = false;
    await act(() => clerk.setActive({ session: 'sess_2' }));
    expect(await screen.findByText(/role migration is in progress/)).toBeVisible();
    expect(roles.requests).toHaveLength(0);
    roles.release();
  });

  it('keeps the members table loading until roles load', async () => {
    serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    const roles = holdRequests('get', '/v1/organizations/:organizationId/roles');
    const { clerk, rerender } = await renderWithClerk(<div />);
    const activeOrganization = clerk.organization;
    if (!activeOrganization) {
      throw new Error('Expected an active organization');
    }
    const getMemberships = vi.spyOn(activeOrganization, 'getMemberships');
    rerender(<OrganizationProfileMembersPanel />);
    await waitFor(() => expect(getMemberships).toHaveBeenCalled());
    await act(async () => {
      await getMemberships.mock.results[0]?.value;
    });
    await waitFor(() => expect(roles.requests).toHaveLength(1));
    expect(screen.getByRole('table', { name: 'Members' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Bob Smith')).toBeNull();
    roles.release();
    expect(await screen.findByRole('combobox', { name: /^Change role for Bob Smith/ })).toBeVisible();
    expect(screen.getByRole('table', { name: 'Members' })).toHaveAttribute('aria-busy', 'false');
  });

  it('keeps the members table loading for a reader until roles load', async () => {
    serve();
    const roles = holdRequests('get', '/v1/organizations/:organizationId/roles');
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    await waitFor(() => expect(roles.requests).toHaveLength(1));
    expect(screen.getByRole('table', { name: 'Members' })).toHaveAttribute('aria-busy', 'true');
    roles.release();
    expect(await screen.findByText('Bob Smith')).toBeVisible();
    expect(screen.getByRole('table', { name: 'Members' })).toHaveAttribute('aria-busy', 'false');
  });

  it('shows the membership role label when the role is absent from available options', async () => {
    const fapi = serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    fapi.memberships[1] = fapiMembership(organization, { ...bob, role: 'org:retired', role_name: 'Retired' });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await screen.findByText('Retired')).toBeVisible();
    expect(screen.queryByRole('combobox', { name: /^Change role for Bob Smith/ })).toBeNull();
  });

  it('retries a failed member load', async () => {
    __createClerkTestQueryClient().setDefaultOptions({ queries: { retryDelay: 0 } });
    serve();
    const members = holdRequests('get', '/v1/organizations/:organizationId/memberships');
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    await waitFor(() => expect(members.requests).toHaveLength(1));
    members.fail({ status: 400, code: 'network_error', longMessage: 'Unavailable' });
    await waitFor(() => expect(screen.getByText('Unable to load members')).toBeVisible());
    serve(undefined, reseedFapi);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Bob Smith')).toBeVisible();
  });

  it('replaces rows with the table error state and retries when refreshing the current page fails', async () => {
    __createClerkTestQueryClient().setDefaultOptions({ queries: { retryDelay: 0 } });
    serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await screen.findByText('Bob Smith')).toBeVisible();
    const members = holdRequests('get', '/v1/organizations/:organizationId/memberships');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('combobox', { name: /^Change role for Bob Smith/ }));
    await user.click(await screen.findByRole('option', { name: 'Admin' }));
    await waitFor(() => expect(members.requests).toHaveLength(1));
    members.fail({ status: 400, code: 'network_error', longMessage: 'Unavailable' });
    await waitFor(() => expect(screen.getByText('Unable to load members')).toBeVisible());
    expect(screen.queryByText('Bob Smith')).toBeNull();
    const table = within(screen.getByRole('table', { name: 'Members' }));
    expect(table.getByRole('alert')).toHaveTextContent('Unable to load members');
    serve(['org:sys_memberships:read', 'org:sys_memberships:manage'], reseedFapi);
    await user.click(table.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Unable to load members')).toBeNull());
    expect(screen.getByText('Bob Smith')).toBeVisible();
  });

  it('does not offer mutation controls for the current or deprovisioned member', async () => {
    const fapi = serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    fapi.client = {
      ...fapi.client,
      sessions: fapi.client.sessions.map(session => ({
        ...session,
        user: { ...session.user, first_name: 'Alice', last_name: '' },
      })),
    };
    fapi.memberships[0] = fapiMembership(organization, {
      id: 'orgmem_self',
      permissions: manage,
      public_user_data: {
        user_id: 'user_1',
        first_name: 'Alice',
        last_name: '',
        identifier: 'alice@example.com',
        image_url: '',
        has_image: false,
      },
    });
    fapi.memberships[1] = fapiMembership(organization, {
      ...bob,
      public_user_data: {
        ...bob.public_user_data,
        deprovisioned: true,
        user_id: 'user_2',
        first_name: 'Bob',
        last_name: 'Smith',
        identifier: 'bob@example.com',
        image_url: '',
        has_image: false,
      },
    });
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await screen.findByText('Alice')).toBeVisible();
    expect(await screen.findByRole('combobox', { name: /^Change role for Alice/ })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Manage Alice' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: /^Change role for Bob Smith/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Manage Bob Smith' })).toBeNull();
  });

  it('returns to the previous page after removing its last member', async () => {
    const fapi = serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    fapi.memberships = [
      fapi.memberships[0] ?? fapiMembership(organization),
      ...Array.from({ length: 9 }, (_, index) =>
        fapiMembership(organization, {
          id: `orgmem_extra_${index}`,
          public_user_data: {
            user_id: `user_extra_${index}`,
            first_name: `Extra${index}`,
            last_name: '',
            identifier: `extra${index}@example.com`,
            image_url: '',
            has_image: false,
          },
        }),
      ),
      bob,
    ];
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Next members page' }));
    expect(await screen.findByText('Bob Smith')).toBeVisible();
    await openMenu(user, screen.getByRole('button', { name: 'Manage Bob Smith' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove from organization' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove from organization' }),
    );
    await waitFor(() => expect(fapi.memberships.some(item => item.id === bob.id)).toBe(false));
    expect(await screen.findByText('Extra0')).toBeVisible();
    expect(screen.queryByText('Bob Smith')).toBeNull();
  });

  it('locks role actions while updating and keeps a failed change available to retry', async () => {
    serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    await renderWithClerk(<OrganizationProfileMembersPanel />);
    const user = userEvent.setup();
    const role = await screen.findByRole('combobox', { name: /^Change role for Bob Smith/ });
    const update = holdRequests('post', '/v1/organizations/:organizationId/memberships/:userId');
    await user.click(role);
    await user.click(await screen.findByRole('option', { name: 'Admin' }));
    await waitFor(() => expect(update.requests).toHaveLength(1));
    expect(role).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Manage Bob Smith' })).toBeDisabled();
    update.fail({ status: 400, code: 'role_rejected', longMessage: 'Role rejected by server' });
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Role rejected by server'));
    expect(screen.getByRole('alert')).toHaveAttribute('data-color', 'negative');
    const retry = serve(['org:sys_memberships:read', 'org:sys_memberships:manage'], reseedFapi);
    await user.click(await screen.findByRole('combobox', { name: /^Change role for Bob Smith/ }));
    await user.click(await screen.findByRole('option', { name: 'Admin' }));
    await waitFor(() => expect(retry.memberships.find(item => item.id === bob.id)?.role).toBe('org:admin'));
  });

  it('shows localized role names in the role list', async () => {
    serve(['org:sys_memberships:read', 'org:sys_memberships:manage']);
    await renderWithClerk(
      <MosaicLocalizationContext.Provider
        value={resolveLocalization({ overrides: { roles: { 'org:admin': 'Administrateur', 'org:member': 'Membre' } } })}
      >
        <OrganizationProfileMembersPanel />
      </MosaicLocalizationContext.Provider>,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('combobox', { name: /^Change role for Bob Smith/ }));
    expect(await screen.findByRole('option', { name: 'Administrateur' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Membre' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Admin' })).toBeNull();
  });

  it('resets the search and rows when the active organization changes', async () => {
    const other = fapiOrganization({ id: 'org_2', name: 'Other' });
    const first = fapiMembership(organization, { permissions: ['org:sys_memberships:read'] });
    const second = fapiMembership(other, { permissions: ['org:sys_memberships:read'] });
    const alice = fapiUser({ id: 'user_1', organization_memberships: [first, second] });
    const carol = fapiMembership(other, {
      id: 'orgmem_carol',
      public_user_data: {
        user_id: 'user_3',
        first_name: 'Carol',
        last_name: 'Jones',
        identifier: 'carol@example.com',
        image_url: '',
        has_image: false,
      },
    });
    serveFapi({
      client: fapiClient([fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: organization.id })]),
      memberships: { user_1: [first, second], user_2: [bob], user_3: [carol] },
    });
    const { clerk } = await renderWithClerk(<OrganizationProfileMembersPanel />);
    await userEvent.setup().type(await screen.findByRole('searchbox', { name: 'Search members' }), 'Bob');
    expect(await screen.findByText('Bob Smith')).toBeVisible();
    await act(() => clerk.setActive({ organization: other.id }));
    expect(await screen.findByText('Carol Jones')).toBeVisible();
    expect(screen.queryByText('Bob Smith')).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Search members' })).toHaveValue('');
  });

  it('shows cached roles without loading again when the panel remounts', async () => {
    serve(manage);
    const view = await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await screen.findByRole('combobox', { name: /^Change role for Bob Smith/ })).toBeVisible();
    view.rerender(<div />);
    const roles = holdRequests('get', '/v1/organizations/:organizationId/roles');

    view.rerender(<OrganizationProfileMembersPanel />);

    expect(screen.getByRole('table', { name: 'Members' })).toHaveAttribute('aria-busy', 'false');
    expect(screen.getByRole('combobox', { name: /^Change role for Bob Smith/ })).toBeVisible();
    expect(roles.requests).toHaveLength(0);
    roles.release();
  });

  it('loads the roles of the organization it switches to', async () => {
    const other = fapiOrganization({ id: 'org_2', name: 'Other' });
    const first = fapiMembership(organization, { permissions: manage });
    const second = fapiMembership(other, { permissions: manage });
    const alice = fapiUser({ id: 'user_1', organization_memberships: [first, second] });
    const carol = fapiMembership(other, {
      id: 'orgmem_carol',
      public_user_data: {
        user_id: 'user_3',
        first_name: 'Carol',
        last_name: 'Jones',
        identifier: 'carol@example.com',
        image_url: '',
        has_image: false,
      },
    });
    const fapi = serveFapi({
      client: fapiClient([fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: organization.id })]),
      memberships: { user_1: [first, second], user_2: [bob], user_3: [carol] },
      roles: [adminRole, memberRole],
    });
    const { clerk } = await renderWithClerk(<OrganizationProfileMembersPanel />);
    expect(await screen.findByRole('combobox', { name: /^Change role for Bob Smith/ })).toBeVisible();

    fapi.roles = [memberRole, { ...adminRole, id: 'role_owner', key: 'org:owner', name: 'Owner' }];
    const roles = holdRequests('get', '/v1/organizations/:organizationId/roles');
    await act(() => clerk.setActive({ organization: other.id }));
    await waitFor(() => expect(roles.requests).toHaveLength(1));
    expect(new URL(roles.requests[0]?.url ?? '').pathname).toBe('/v1/organizations/org_2/roles');
    roles.release();

    await userEvent.setup().click(await screen.findByRole('combobox', { name: /^Change role for Carol Jones/ }));
    expect(await screen.findByRole('option', { name: 'Owner' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Admin' })).toBeNull();
  });

  it('requests failed roles again on remount only once the failure is two minutes old', async () => {
    serve(manage);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      worker.use(
        http.get(
          fapiUrl('/v1/organizations/:organizationId/roles'),
          () =>
            HttpResponse.json(
              { errors: [{ code: 'roles_unavailable', message: 'roles_unavailable' }] },
              { status: 400 },
            ),
          { once: true },
        ),
      );
      const view = await renderWithClerk(<OrganizationProfileMembersPanel />);
      await waitFor(() => expect(screen.getByRole('table', { name: 'Members' })).toHaveAttribute('aria-busy', 'false'));
      const retried = holdRequests('get', '/v1/organizations/:organizationId/roles');

      vi.setSystemTime(Date.now() + 119_000);
      view.rerender(<div />);
      view.rerender(<OrganizationProfileMembersPanel />);
      expect(await screen.findByText('Bob Smith')).toBeVisible();
      expect(screen.queryByRole('combobox', { name: /^Change role for Bob Smith/ })).toBeNull();
      expect(retried.requests).toHaveLength(0);

      vi.setSystemTime(Date.now() + 2_000);
      view.rerender(<div />);
      view.rerender(<OrganizationProfileMembersPanel />);
      await waitFor(() => expect(retried.requests).toHaveLength(1));
      retried.release();
      expect(await screen.findByRole('combobox', { name: /^Change role for Bob Smith/ })).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });
});
