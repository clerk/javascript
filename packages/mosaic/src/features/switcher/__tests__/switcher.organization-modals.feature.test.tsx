import type { RoleJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';

import { type FakeFapiSeed, holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnvironment,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import type { MosaicExperimental } from '../../../hooks/use-mosaic-experimental';
import { MosaicProvider } from '../../../mosaic-provider';
import { PortalProvider } from '../../../primitives/portal';
import type { SwitcherProps } from '../switcher';
import { Switcher } from '../switcher';

beforeAll(async () => {
  await Promise.all([
    import('../../create-organization/create-organization.modal-content'),
    import('../../invite-members/invite-members.modal-content'),
  ]);
});

const role = (key: string, name: string): RoleJSON => ({
  object: 'role',
  id: `role_${key}`,
  key,
  name,
  description: '',
  permissions: [],
  created_at: 0,
  updated_at: 0,
});

const acme = fapiOrganization({ id: 'org_1', name: 'Acme', members_count: 3 });
const beta = fapiOrganization({ id: 'org_2', name: 'Beta' });
const other = fapiOrganization({ id: 'org_9', name: 'Other' });
const memberships = [
  fapiMembership(acme, { permissions: ['org:sys_memberships:manage'] }),
  fapiMembership(beta, { permissions: ['org:sys_memberships:manage'] }),
  fapiMembership(other),
];
const alice = fapiUser({ id: 'user_1', first_name: 'Alice', organization_memberships: memberships });

function signedIn(): FakeFapiSeed {
  return {
    environment: fapiEnvironment({ display_config: { after_create_organization_url: '/dashboard' } }),
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: 'org_1' })]),
    memberships: { user_1: memberships },
    roles: [role('org:admin', 'Admin'), role('org:member', 'Member')],
  };
}

async function renderSwitcher(experimental: MosaicExperimental, props: SwitcherProps = {}) {
  const fapi = serveFapi(signedIn());
  const view = await renderWithClerk(<Switcher {...props} />, undefined, undefined, experimental);
  return { ...view, fapi };
}

type User = ReturnType<typeof userEvent.setup>;

const popup = () => screen.queryByRole('dialog', { name: 'Account' });
const createDialog = () => screen.queryByRole('dialog', { name: 'Create organization' });
const inviteDialog = () => screen.queryByRole('dialog', { name: 'Invite members' });

async function openSwitcher() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /Open account menu/ }));
  expect(popup()).toBeInTheDocument();
  return user;
}

async function openCreate() {
  const user = await openSwitcher();
  await user.click(await screen.findByRole('button', { name: 'Add organization' }));
  const dialog = await screen.findByRole('dialog', { name: 'Create organization' });
  return { user, dialog: within(dialog) };
}

async function create(user: User, name: string) {
  const dialog = within(await screen.findByRole('dialog', { name: 'Create organization' }));
  await user.type(await dialog.findByRole('textbox', { name: 'Name' }), name);
  await user.click(dialog.getByRole('button', { name: 'Create organization' }));
}

function positionOf(element: HTMLElement) {
  let node: HTMLElement | null = element;
  while (node && node.style.position === '') {
    node = node.parentElement;
  }
  return node?.style.position;
}

async function openInvite() {
  const user = await openSwitcher();
  await user.click(screen.getByRole('button', { name: 'Invite members' }));
  const dialog = await screen.findByRole('dialog', { name: 'Invite members' });
  return { user, dialog: within(dialog) };
}

describe('Switcher with experimental.newCreateOrganization', () => {
  const flag = { newCreateOrganization: true };

  it("opens Mosaic's create organization modal instead of Clerk's, and closes the menu", async () => {
    const { clerk, navigate } = await renderSwitcher(flag);
    const openCreateOrganization = vi.spyOn(clerk, 'openCreateOrganization');

    const { dialog } = await openCreate();

    expect(await dialog.findByRole('textbox', { name: 'Name' })).toBeVisible();
    expect(openCreateOrganization).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    await waitFor(() => expect(popup()).toBeNull());
  });

  it('leaves the invite members action on Clerk without its own flag', async () => {
    const { clerk } = await renderSwitcher(flag);
    const openInviteMembers = vi.spyOn(clerk, 'openInviteMembers').mockImplementation(() => {});
    const user = await openSwitcher();

    await user.click(screen.getByRole('button', { name: 'Invite members' }));

    expect(openInviteMembers).toHaveBeenCalled();
  });

  it('creates the organization, invites members, then follows afterCreateOrganizationUrl and closes', async () => {
    const { fapi, navigate } = await renderSwitcher(flag, { afterCreateOrganizationUrl: '/orgs/:slug' });
    const { user, dialog } = await openCreate();

    await create(user, 'Acme Inc');
    await user.type(await dialog.findByRole('textbox', { name: 'Email' }), 'grace@example.com{Enter}');
    const roles = dialog.getByRole('combobox', { name: /Role/ });
    await waitFor(() => expect(roles).toBeEnabled());
    await user.click(roles);
    await user.click(await screen.findByRole('option', { name: 'Member' }));
    await user.click(dialog.getByRole('button', { name: 'Send invitations' }));
    await user.click(await dialog.findByRole('button', { name: 'Finish' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/orgs/acme-inc'));
    await waitFor(() => expect(createDialog()).toBeNull());
    expect(fapi.organizationInvitations.map(item => item.email_address)).toEqual(['grace@example.com']);
  });

  it('skips the invitations, then navigates and closes, with skipInvitationScreen', async () => {
    const { navigate } = await renderSwitcher(flag, { skipInvitationScreen: true });
    const { user } = await openCreate();

    await create(user, 'Acme Inc');

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
    await waitFor(() => expect(createDialog()).toBeNull());
  });

  it('closes on the invite step without navigating', async () => {
    const { fapi, navigate } = await renderSwitcher(flag);
    const { user, dialog } = await openCreate();

    await create(user, 'Acme Inc');
    expect(await dialog.findByRole('heading', { name: 'Invite new members' })).toBeVisible();
    await user.keyboard('{Escape}');

    await waitFor(() => expect(createDialog()).toBeNull());
    expect(navigate).not.toHaveBeenCalled();
    expect(fapi.memberships.map(membership => membership.organization.name)).toContain('Acme Inc');
  });

  it('opens with focus on Close, like the profile modals', async () => {
    await renderSwitcher(flag);
    const { dialog } = await openCreate();

    await waitFor(() => expect(dialog.getByRole('button', { name: 'Close' })).toHaveFocus());
  });

  it('stays open while the organization is being created', async () => {
    await renderSwitcher(flag);
    const { user, dialog } = await openCreate();
    const hold = holdRequests('post', '/v1/organizations');

    await create(user, 'Acme Inc');
    await waitFor(() => expect(hold.requests).toHaveLength(1));
    await user.keyboard('{Escape}');

    expect(createDialog()).toBeInTheDocument();
    hold.release();
    expect(await dialog.findByRole('heading', { name: 'Invite new members' })).toBeVisible();
  });

  it("restored from the URL without options, follows the environment's afterCreateOrganizationUrl", async () => {
    const original = window.location.href;
    onTestFinished(() => window.history.replaceState(null, '', original));
    window.history.replaceState(null, '', '/page?.modal.create-organization=');
    serveFapi(signedIn());
    const { navigate } = await renderWithClerk(
      <MosaicProvider routing={{ modals: 'query' }}>
        <Switcher />
      </MosaicProvider>,
      undefined,
      undefined,
      flag,
    );
    const user = userEvent.setup();

    await create(user, 'Acme Inc');
    await user.click(await screen.findByRole('button', { name: 'Skip' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
    await waitFor(() => expect(createDialog()).toBeNull());
  });

  it('navigates instead when a URL routes it', async () => {
    const { clerk, navigate } = await renderSwitcher(flag, { createOrganizationUrl: '/new-org' });
    const openCreateOrganization = vi.spyOn(clerk, 'openCreateOrganization');
    const user = await openSwitcher();

    await user.click(await screen.findByRole('button', { name: 'Add organization' }));

    expect(navigate).toHaveBeenCalledWith('/new-org');
    expect(openCreateOrganization).not.toHaveBeenCalled();
    expect(createDialog()).toBeNull();
  });

  it('opens into the portal root the app provides', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => container.remove());
    serveFapi(signedIn());
    await renderWithClerk(
      <PortalProvider container={container}>
        <Switcher />
      </PortalProvider>,
      undefined,
      undefined,
      flag,
    );

    await openCreate();

    expect(within(container).getByRole('dialog', { name: 'Create organization' })).toBeInTheDocument();
  });

  it('closes when the user signs out', async () => {
    const { clerk } = await renderSwitcher(flag);
    await openCreate();

    await act(() => clerk.signOut());

    await waitFor(() => expect(createDialog()).toBeNull());
  });
});

describe('Switcher with experimental.newInviteMembers', () => {
  const flag = { newInviteMembers: true };

  it("sends invitations from Mosaic's invite members modal instead of Clerk's, then closes", async () => {
    const { clerk, fapi } = await renderSwitcher(flag);
    const openInviteMembers = vi.spyOn(clerk, 'openInviteMembers');
    const { user, dialog } = await openInvite();

    await user.type(dialog.getByRole('textbox', { name: 'Email' }), 'grace@example.com{Enter}');
    const roles = dialog.getByRole('combobox', { name: /Role/ });
    await waitFor(() => expect(roles).toBeEnabled());
    await user.click(roles);
    await user.click(await screen.findByRole('option', { name: 'Member' }));
    await user.click(dialog.getByRole('button', { name: 'Send invites' }));

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Invitation sent' })).toBeVisible());
    await waitFor(() => expect(inviteDialog()).toBeNull());
    expect(fapi.organizationInvitations.map(item => [item.email_address, item.role])).toEqual([
      ['grace@example.com', 'org:member'],
    ]);
    expect(openInviteMembers).not.toHaveBeenCalled();
  });

  it('leaves the create organization action on Clerk without its own flag', async () => {
    const { clerk } = await renderSwitcher(flag);
    const openCreateOrganization = vi.spyOn(clerk, 'openCreateOrganization').mockImplementation(() => {});
    const user = await openSwitcher();

    await user.click(await screen.findByRole('button', { name: 'Add organization' }));

    expect(openCreateOrganization).toHaveBeenCalled();
  });

  it('stays open while the invitations are being sent', async () => {
    await renderSwitcher(flag);
    const { user, dialog } = await openInvite();
    const roles = dialog.getByRole('combobox', { name: /Role/ });
    await waitFor(() => expect(roles).toBeEnabled());
    await user.click(roles);
    await user.click(await screen.findByRole('option', { name: 'Member' }));
    await user.type(dialog.getByRole('textbox', { name: 'Email' }), 'grace@example.com{Enter}');
    const bulk = holdRequests('post', '/v1/organizations/:organizationId/invitations/bulk');

    await user.click(dialog.getByRole('button', { name: 'Send invites' }));
    await waitFor(() => expect(bulk.requests).toHaveLength(1));
    await user.keyboard('{Escape}');

    expect(inviteDialog()).toBeInTheDocument();
    bulk.release();
    await waitFor(() => expect(inviteDialog()).toBeNull());
  });

  it('opens with focus on Close, like the profile modals', async () => {
    await renderSwitcher(flag);
    const { dialog } = await openInvite();

    await waitFor(() => expect(dialog.getByRole('button', { name: 'Close' })).toHaveFocus());
  });

  it('stays open and starts over for the new organization when the user switches to one they can invite to', async () => {
    const { clerk, fapi } = await renderSwitcher(flag);
    const { user, dialog } = await openInvite();
    await user.type(dialog.getByRole('textbox', { name: 'Email' }), 'grace@example.com{Enter}');
    expect(dialog.getByText('grace@example.com')).toBeVisible();

    await act(() => clerk.setActive({ organization: 'org_2' }));

    const reopened = within(await screen.findByRole('dialog', { name: 'Invite members' }));
    await waitFor(() => expect(reopened.queryByText('grace@example.com')).toBeNull());
    await user.type(reopened.getByRole('textbox', { name: 'Email' }), 'ada@example.com{Enter}');
    const roles = reopened.getByRole('combobox', { name: /Role/ });
    await waitFor(() => expect(roles).toBeEnabled());
    await user.click(roles);
    await user.click(await screen.findByRole('option', { name: 'Member' }));
    await user.click(reopened.getByRole('button', { name: 'Send invites' }));

    await waitFor(() => expect(inviteDialog()).toBeNull());
    expect(fapi.organizationInvitations.map(item => [item.email_address, item.organization_id])).toEqual([
      ['ada@example.com', 'org_2'],
    ]);
  });

  it('closes on Cancel', async () => {
    await renderSwitcher(flag);
    const { user, dialog } = await openInvite();

    await user.click(dialog.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(inviteDialog()).toBeNull());
  });

  it('opens into the portal root the app provides', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => container.remove());
    serveFapi(signedIn());
    await renderWithClerk(
      <PortalProvider container={container}>
        <Switcher />
      </PortalProvider>,
      undefined,
      undefined,
      flag,
    );

    await openInvite();

    expect(within(container).getByRole('dialog', { name: 'Invite members' })).toBeInTheDocument();
  });

  it('positions its role list with the strategy the app provides', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => container.remove());
    serveFapi(signedIn());
    await renderWithClerk(
      <PortalProvider
        container={container}
        strategy='fixed'
      >
        <Switcher />
      </PortalProvider>,
      undefined,
      undefined,
      flag,
    );
    const { user, dialog } = await openInvite();

    const roles = dialog.getByRole('combobox', { name: /Role/ });
    await waitFor(() => expect(roles).toBeEnabled());
    await user.click(roles);
    const list = await screen.findByRole('listbox');

    expect(positionOf(list)).toBe('fixed');
  });

  it('closes when the active organization no longer lets the user invite', async () => {
    const { clerk } = await renderSwitcher(flag);
    await openInvite();

    await act(() => clerk.setActive({ organization: 'org_9' }));

    await waitFor(() => expect(inviteDialog()).toBeNull());
  });

  it('closes when the user signs out', async () => {
    const { clerk } = await renderSwitcher(flag);
    await openInvite();

    await act(() => clerk.signOut());

    await waitFor(() => expect(inviteDialog()).toBeNull());
  });
});
