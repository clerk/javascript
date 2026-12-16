import type { CustomPage, UserJSON, Web3WalletJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page } from 'vitest/browser';

import { deferred } from '../../../__tests__/async';
import { type FakeFapiSeed, holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEmailAddress,
  fapiEnvironment,
  fapiInvitation,
  fapiMembership,
  fapiOrganization,
  fapiPhoneNumber,
  fapiSession,
  fapiSuggestion,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { openMenu } from '../../../__tests__/feature/menu';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { PortalProvider } from '../../../primitives/portal';
import type { MosaicProfile } from '../../profile-pages/profile-pages.types';
import type { SwitcherProps } from '../switcher';
import { Switcher } from '../switcher';

const acme = fapiOrganization({ id: 'org_1', name: 'Acme', members_count: 3 });
const other = fapiOrganization({ id: 'org_9', name: 'Other' });
const beta = fapiOrganization({ id: 'org_2', name: 'Beta' });
const gamma = fapiOrganization({ id: 'org_3', name: 'Gamma' });

const aliceMemberships = [fapiMembership(acme, { permissions: ['org:sys_memberships:manage'] }), fapiMembership(other)];

const alice = fapiUser({
  id: 'user_1',
  first_name: 'Alice',
  last_name: 'Smith',
  username: 'alice',
  email_addresses: [fapiEmailAddress({ id: 'idn_alice', email_address: 'alice@example.com' })],
  organization_memberships: aliceMemberships,
});

const bob = fapiUser({
  id: 'user_2',
  first_name: 'Bob',
  last_name: 'Jones',
  email_addresses: [fapiEmailAddress({ id: 'idn_bob', email_address: 'bob@example.com' })],
});

const aliceSession = fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: 'org_1' });
const bobSession = fapiSession({ id: 'sess_2', user: bob });

function signedIn(overrides: FakeFapiSeed = {}): FakeFapiSeed {
  return {
    client: fapiClient([aliceSession, bobSession]),
    memberships: aliceMemberships,
    invitations: [fapiInvitation('inv_1', gamma)],
    suggestions: [fapiSuggestion('sug_1', beta)],
    ...overrides,
  };
}

function tree(props: SwitcherProps = {}) {
  return (
    <div data-testid='host'>
      <Switcher {...props} />
    </div>
  );
}

function renderSwitcher(props: SwitcherProps = {}, seed: FakeFapiSeed = signedIn(), profile?: MosaicProfile) {
  const fapi = serveFapi(seed);
  return renderWithClerk(tree(props), undefined, undefined, undefined, profile).then(view => ({ ...view, fapi }));
}

type User = ReturnType<typeof userEvent.setup>;

const host = () => screen.getByTestId('host');
const trigger = () => screen.getByRole('button', { name: /Open account menu/ });
const popup = () => screen.queryByRole('dialog', { name: 'Account' });
const waiting = () =>
  Array.from(popup()?.querySelectorAll('button') ?? []).some(button => button.getAttribute('aria-disabled') === 'true');
const signOut = () => within(requiredPopup()).getByRole('button', { name: 'Sign out' });

async function open() {
  const user = userEvent.setup();
  await user.click(trigger());
  expect(popup()).toBeInTheDocument();
  return user;
}

async function openSettings(user: User, label: string) {
  await openMenu(user, within(requiredPopup()).getByRole('button', { name: 'Settings' }));
  await user.click(screen.getByRole('menuitem', { name: label }));
}

async function openAccounts(user: User) {
  return openMenu(user, screen.getByRole('button', { name: 'Switch account' }));
}

function requiredPopup() {
  const surface = popup();
  if (!surface) {
    throw new Error('expected the popover to be open');
  }
  return surface;
}

const reading = (...names: string[]) =>
  within(requiredPopup())
    .queryAllByText(new RegExp(`^(${names.join('|')})$`))
    .filter(node => !node.closest('.cl-switcher-header'))
    .map(node => node.textContent);

const current = () =>
  Array.from(requiredPopup().querySelectorAll('[aria-current="true"]')).map(node => node.textContent);

const alone = () => signedIn({ client: fapiClient([aliceSession]) });

const noOffers = (overrides = {}) => signedIn({ invitations: [], suggestions: [], ...overrides });

const personalSession = fapiSession({ id: 'sess_1', user: alice });

const terms = { label: 'Terms', path: 'terms', content: <p>Terms body</p> };

function instanceWith({
  billing = false,
  apiKeys = false,
  sso = false,
  directorySync = false,
}: {
  billing?: boolean;
  apiKeys?: boolean;
  sso?: boolean;
  directorySync?: boolean;
}) {
  const base = fapiEnvironment({
    api_keys_settings: { user_api_keys_enabled: apiKeys, orgs_api_keys_enabled: apiKeys },
  });
  return {
    ...base,
    commerce_settings: {
      ...base.commerce_settings,
      billing: {
        ...base.commerce_settings.billing,
        user: { enabled: billing, has_paid_plans: false },
        organization: { enabled: billing, has_paid_plans: false },
      },
    },
    user_settings: {
      ...base.user_settings,
      enterprise_sso: { enabled: sso, self_serve_sso: sso, self_serve_directory_sync: directorySync },
    },
  };
}

async function openWithList() {
  const user = await open();
  await waitFor(() => expect(screen.queryByText('Loading organizations…')).toBeNull());
  return user;
}

describe('Switcher', () => {
  describe.each(['combined', 'user'] as const)('in %s mode', mode => {
    it('renders nothing while Clerk is still loading', async () => {
      serveFapi(signedIn());
      const client = holdRequests('get', '/v1/client');
      const rendering = renderWithClerk(tree({ mode }));

      await waitFor(() => expect(client.requests).toHaveLength(1));
      expect(host()).toBeEmptyDOMElement();

      client.release();
      await rendering;
      expect(trigger()).toBeInTheDocument();
    });

    it('renders nothing, not even its fallback, when nobody is signed in', async () => {
      await renderSwitcher({ mode, fallback: <output>Loading</output> }, signedIn({ client: fapiClient() }));

      expect(host()).toBeEmptyDOMElement();
    });

    it('leaves organizations out entirely when the instance has them disabled', async () => {
      await renderSwitcher(
        { mode },
        signedIn({ environment: fapiEnvironment({ organization_settings: { enabled: false } }) }),
      );

      expect(screen.getByRole('button', { name: 'Open account menu for Alice Smith' })).toBeInTheDocument();
      const user = await open();

      for (const name of ['Acme', 'Other', 'Beta', 'Gamma', 'Personal account']) {
        expect(screen.queryByText(name)).toBeNull();
      }
      expect(screen.queryByRole('button', { name: 'Add organization' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Invite members' })).toBeNull();

      expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
      const menu = await openAccounts(user);
      expect(within(menu).getByRole('menuitemradio', { name: 'bob@example.com' })).toBeInTheDocument();
    });
  });

  it('keeps the popover closed until the trigger is clicked', async () => {
    await renderSwitcher();

    expect(trigger()).toBeInTheDocument();
    expect(popup()).toBeNull();
  });

  it('lists the organizations and the account when opened', async () => {
    await renderSwitcher();
    await open();

    expect(await screen.findByRole('button', { name: 'Other' })).toBeInTheDocument();
    expect(requiredPopup().querySelector('.cl-switcher-header-description')).toHaveTextContent('alice');
  });

  describe('switching organization', () => {
    it('makes the selected organization active and closes', async () => {
      const { navigate } = await renderSwitcher();
      const user = await open();

      await user.click(await screen.findByRole('button', { name: 'Other' }));
      await waitFor(() => expect(popup()).toBeNull());

      await open();
      expect(await screen.findByRole('button', { name: 'Acme' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Other' })).toBeNull();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('leaves the active organization for the personal account', async () => {
      await renderSwitcher();
      const user = await open();

      await user.click(await screen.findByRole('button', { name: 'Personal account' }));
      await waitFor(() => expect(popup()).toBeNull());

      await open();
      expect(await screen.findByRole('button', { name: 'Acme' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Personal account' })).toBeNull();
    });

    it('drops the personal account where the app hides it', async () => {
      await renderSwitcher({ hidePersonal: true });
      await open();

      expect(await screen.findByRole('button', { name: 'Other' })).toBeInTheDocument();
      expect(screen.queryByText('Personal account')).toBeNull();
    });

    it('leads with the account, and lists no personal account, when the instance forces an organization and none is active', async () => {
      await renderSwitcher(
        {},
        signedIn({
          environment: fapiEnvironment({ organization_settings: { force_organization_selection: true } }),
          client: fapiClient([fapiSession({ id: 'sess_1', user: alice }), bobSession]),
        }),
      );

      expect(trigger()).toHaveAccessibleName('Open account menu for Alice Smith');
      await openWithList();

      expect(screen.queryByText('No organization selected')).toBeNull();
      expect(screen.queryByText('Personal account')).toBeNull();
      expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    });

    it('lists no organizations on an account-only surface', async () => {
      await renderSwitcher({ mode: 'user' });
      const user = await open();

      const menu = await openAccounts(user);
      expect(within(menu).getByRole('menuitemradio', { name: 'bob@example.com' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Other' })).toBeNull();
    });
  });

  describe('accounts', () => {
    it('switches to another signed-in account and stays open', async () => {
      await renderSwitcher();
      const user = await open();

      const menu = await openAccounts(user);
      await user.click(within(menu).getByRole('menuitemradio', { name: 'bob@example.com' }));

      await waitFor(() => expect(trigger()).toHaveAccessibleName('Open account menu for Bob Jones'));
      await waitFor(() => expect(waiting()).toBe(false));
      expect(popup()).toBeInTheDocument();
    });

    it('closes the flyout without switching when the account it is on is picked', async () => {
      const { navigate } = await renderSwitcher();
      const user = await open();

      const menu = await openAccounts(user);
      await user.click(within(menu).getByRole('menuitemradio', { name: 'alice' }));

      await waitFor(() => expect(menu).not.toBeInTheDocument());
      expect(navigate).not.toHaveBeenCalled();
      expect(waiting()).toBe(false);
    });

    it('lands a switched account where the instance sends it', async () => {
      const { navigate } = await renderSwitcher(
        {},
        signedIn({ environment: fapiEnvironment({ display_config: { after_switch_session_url: '/switched' } }) }),
      );
      const user = await open();

      const menu = await openAccounts(user);
      await user.click(within(menu).getByRole('menuitemradio', { name: 'bob@example.com' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringMatching(/\/switched$/)));
    });

    it('signs out of the active account alone while another stays signed in', async () => {
      const { fapi, navigate } = await renderSwitcher();
      const user = await open();

      await user.click(signOut());

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/after-single-sign-out'));
      expect(fapi.client.sessions.map(session => session.id)).toEqual(['sess_2']);
    });

    it('does not reopen after signing out of the last account and signing back in', async () => {
      const { clerk, fapi, navigate } = await renderSwitcher({}, signedIn({ client: fapiClient([aliceSession]) }));
      const user = await open();

      await user.click(signOut());
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
      await waitFor(() => expect(host()).toBeEmptyDOMElement());

      fapi.client = fapiClient([aliceSession]);
      await act(async () => {
        await clerk.client?.reload();
        await clerk.setActive({ session: 'sess_1' });
      });

      expect(trigger()).toBeInTheDocument();
      expect(popup()).toBeNull();
    });

    it('does not reopen after signing out of all accounts and signing back in', async () => {
      const { clerk, fapi, navigate } = await renderSwitcher();
      const user = await open();

      const menu = await openAccounts(user);
      await user.click(within(menu).getByRole('menuitem', { name: 'Sign out of all accounts' }));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
      await waitFor(() => expect(host()).toBeEmptyDOMElement());

      fapi.client = fapiClient([aliceSession]);
      await act(async () => {
        await clerk.client?.reload();
        await clerk.setActive({ session: 'sess_1' });
      });

      expect(trigger()).toBeInTheDocument();
      expect(popup()).toBeNull();
    });

    it('drops add-account and sign-out-of-all in single-session mode', async () => {
      await renderSwitcher(
        {},
        signedIn({
          environment: fapiEnvironment({ auth_config: { single_session_mode: true } }),
          client: fapiClient([aliceSession]),
        }),
      );
      await open();

      expect(screen.queryByRole('button', { name: 'Switch account' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Add account' })).toBeNull();
      expect(signOut()).toBeInTheDocument();
    });
  });

  describe('invitations and suggestions', () => {
    it('accepts an invitation and stays open', async () => {
      await renderSwitcher();
      const user = await open();

      await user.click(await screen.findByRole('button', { name: 'Accept' }));

      await waitFor(() => expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull());
      await waitFor(() => expect(waiting()).toBe(false));
      expect(popup()).toBeInTheDocument();
    });

    it('stays busy until the memberships have reloaded', async () => {
      await renderSwitcher();
      await open();
      await screen.findByRole('button', { name: 'Accept' });
      const reload = holdRequests('get', '/v1/me/organization_memberships');
      vi.useFakeTimers({ shouldAdvanceTime: true });

      try {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        await user.click(screen.getByRole('button', { name: 'Accept' }));
        await waitFor(() => expect(reload.requests).toHaveLength(1));

        await act(() => vi.advanceTimersByTimeAsync(400));
        expect(waiting()).toBe(true);

        reload.release();
        await waitFor(() => expect(waiting()).toBe(false));
      } finally {
        vi.useRealTimers();
      }
      expect(popup()).toBeInTheDocument();
    });

    it('joins a suggested organization and stays open', async () => {
      await renderSwitcher();
      const user = await open();

      await user.click(await screen.findByRole('button', { name: 'Join' }));

      await waitFor(() => expect(screen.queryByRole('button', { name: 'Join' })).toBeNull());
      await waitFor(() => expect(waiting()).toBe(false));
      expect(popup()).toBeInTheDocument();
    });

    it('reports a failed accept, and drops an invitation that is no longer pending', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { fapi } = await renderSwitcher({}, noOffers({ invitations: [fapiInvitation('inv_1', gamma)] }));
      const user = await openWithList();
      const accept = holdRequests('post', '/v1/me/organization_invitations/:id/accept');

      await user.click(screen.getByRole('button', { name: 'Accept' }));
      fapi.invitations = [fapiInvitation('inv_1', gamma, { status: 'revoked' })];
      accept.fail('organization_invitation_not_pending');

      await waitFor(() => expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull());
      expect(reading('Gamma')).toEqual([]);
      expect(log).toHaveBeenCalledWith(
        '[Clerk] User button action failed',
        expect.objectContaining({ errors: [expect.objectContaining({ code: 'organization_invitation_not_pending' })] }),
      );
      expect(popup()).toBeInTheDocument();
    });

    it('shows a suggestion as requested when a failed join finds it already accepted', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { fapi } = await renderSwitcher({}, noOffers({ suggestions: [fapiSuggestion('sug_1', beta)] }));
      const user = await openWithList();
      const join = holdRequests('post', '/v1/me/organization_suggestions/:id/accept');

      await user.click(screen.getByRole('button', { name: 'Join' }));
      fapi.suggestions = [fapiSuggestion('sug_1', beta, { status: 'accepted' })];
      join.fail('organization_suggestion_already_accepted');

      await waitFor(() => expect(reading('Beta', 'Requested')).toEqual(['Beta', 'Requested']));
      expect(screen.queryByRole('button', { name: 'Join' })).toBeNull();
    });

    it('spins inside the join button while the suggestion is joined', async () => {
      await renderSwitcher();
      const user = await open();
      await screen.findByRole('button', { name: 'Join' });
      const join = holdRequests('post', '/v1/me/organization_suggestions/:id/accept');

      await user.click(screen.getByRole('button', { name: 'Join' }));

      const button = screen.getByRole('button', { name: 'Join' });
      expect(button).toHaveAttribute('aria-busy', 'true');
      expect(within(button).getByRole('progressbar')).toBeInTheDocument();

      join.release();
      await waitFor(() => expect(waiting()).toBe(false));
      expect(popup()).toBeInTheDocument();
    });
  });

  describe('handing off', () => {
    it('opens the UserProfile modal and closes when managing the account', async () => {
      const { clerk, navigate } = await renderSwitcher();
      const openUserProfile = vi.spyOn(clerk, 'openUserProfile').mockImplementation(() => {});
      const user = await open();

      await openSettings(user, 'Manage account');

      expect(openUserProfile).toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      await waitFor(() => expect(popup()).toBeNull());
    });

    it('hands the opened profile the portal root the app provides', async () => {
      const container = document.body.appendChild(document.createElement('div'));
      onTestFinished(() => container.remove());
      serveFapi(signedIn());
      const { clerk } = await renderWithClerk(<PortalProvider container={container}>{tree()}</PortalProvider>);
      const openUserProfile = vi.spyOn(clerk, 'openUserProfile').mockImplementation(() => {});
      const user = await open();

      await openSettings(user, 'Manage account');

      expect(openUserProfile.mock.calls[0]?.[0]?.getContainer?.()).toBe(container);
    });

    it('runs a custom menu item and closes', async () => {
      const onClick = vi.fn();
      await renderSwitcher({ customMenuItems: [{ id: 'terms', label: 'Terms of service', onClick }] });
      const user = await open();

      await user.click(screen.getByRole('button', { name: 'Terms of service' }));

      expect(onClick).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(popup()).toBeNull());
    });

    it('renders a custom page into the element the opened profile hands back', async () => {
      const { clerk } = await renderSwitcher({}, undefined, {
        userProfileProps: { customPages: [{ label: 'Terms', path: 'terms', content: <p>Terms body</p> }] },
      });
      const openUserProfile = vi.spyOn(clerk, 'openUserProfile').mockImplementation(() => {});
      const user = await open();

      await openSettings(user, 'Manage account');
      await waitFor(() => expect(popup()).toBeNull());

      const customPages = openUserProfile.mock.calls[0]?.[0]?.customPages ?? [];
      expect(customPages).toHaveLength(1);
      expect(customPages[0]).toMatchObject({ label: 'Terms', url: 'terms' });

      const el = document.createElement('div');
      document.body.appendChild(el);
      act(() => {
        customPages[0]?.mount?.(el);
      });

      expect(within(el).getByText('Terms body')).toBeInTheDocument();
    });

    it('opens the profile with its pages in the order it was given', async () => {
      const { clerk } = await renderSwitcher({}, undefined, {
        userProfileProps: {
          customPages: [{ label: 'Terms', path: 'terms', content: <p>Terms body</p> }],
          pageOrder: ['account', 'terms'],
        },
      });
      const openUserProfile = vi.spyOn(clerk, 'openUserProfile').mockImplementation(() => {});
      const user = await open();

      await openSettings(user, 'Manage account');
      await waitFor(() => expect(popup()).toBeNull());

      const customPages = openUserProfile.mock.calls[0]?.[0]?.customPages ?? [];
      expect(customPages.map((page: CustomPage) => page.label)).toEqual(['account', 'Terms', 'security']);
    });

    it.each([
      { features: {}, pages: ['Terms', 'account', 'security'] },
      { features: { billing: true, apiKeys: true }, pages: ['Terms', 'account', 'security', 'billing', 'apiKeys'] },
    ])('orders the UserProfile pages the instance turns on: $features', async ({ features, pages }) => {
      const { clerk } = await renderSwitcher({}, signedIn({ environment: instanceWith(features) }), {
        userProfileProps: { customPages: [terms], pageOrder: ['terms'] },
      });
      const openUserProfile = vi.spyOn(clerk, 'openUserProfile').mockImplementation(() => {});
      const user = await open();

      await openSettings(user, 'Manage account');
      await waitFor(() => expect(popup()).toBeNull());

      const customPages = openUserProfile.mock.calls[0]?.[0]?.customPages ?? [];
      expect(customPages.map((page: CustomPage) => page.label)).toEqual(pages);
    });

    it.each([
      { features: {}, organization: {}, pages: ['Terms', 'general', 'members'] },
      {
        features: { billing: true, apiKeys: true },
        organization: {},
        pages: ['Terms', 'general', 'members', 'billing', 'apiKeys'],
      },
      { features: { sso: true }, organization: {}, pages: ['Terms', 'general', 'members'] },
      {
        features: { sso: true },
        organization: { self_serve_sso_enabled: true },
        pages: ['Terms', 'general', 'members', 'security'],
      },
      {
        features: { sso: true, directorySync: true },
        organization: {},
        pages: ['Terms', 'general', 'members'],
      },
      {
        features: { sso: true, directorySync: true },
        organization: { self_serve_directory_sync_enabled: true },
        pages: ['Terms', 'general', 'members', 'security'],
      },
    ])(
      'orders the OrganizationProfile pages the instance and organization turn on: $features $organization',
      async ({ features, organization, pages }) => {
        const selfServe = fapiOrganization({ id: 'org_1', name: 'Acme', members_count: 3, ...organization });
        const memberships = [fapiMembership(selfServe, { permissions: ['org:sys_memberships:manage'] })];
        const { clerk } = await renderSwitcher(
          {},
          signedIn({
            environment: instanceWith(features),
            client: fapiClient([
              fapiSession({
                id: 'sess_1',
                user: { ...alice, organization_memberships: memberships },
                last_active_organization_id: 'org_1',
              }),
            ]),
            memberships,
          }),
          { organizationProfileProps: { customPages: [terms], pageOrder: ['terms'] } },
        );
        const openOrganizationProfile = vi.spyOn(clerk, 'openOrganizationProfile').mockImplementation(() => {});
        const user = await open();

        await openSettings(user, 'Manage organization');
        await waitFor(() => expect(popup()).toBeNull());

        const customPages = openOrganizationProfile.mock.calls[0]?.[0]?.customPages ?? [];
        expect(customPages.map((page: CustomPage) => page.label)).toEqual(pages);
      },
    );

    it('opens the InviteMembers modal and closes', async () => {
      const { clerk, navigate } = await renderSwitcher();
      const openInviteMembers = vi.spyOn(clerk, 'openInviteMembers').mockImplementation(() => {});
      const user = await open();

      await user.click(screen.getByRole('button', { name: 'Invite members' }));

      expect(openInviteMembers).toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      await waitFor(() => expect(popup()).toBeNull());
    });

    it('offers no invite to a member who cannot manage memberships', async () => {
      const plain = [fapiMembership(acme), fapiMembership(other)];
      await renderSwitcher(
        {},
        signedIn({
          client: fapiClient([fapiSession({ ...aliceSession, user: { ...alice, organization_memberships: plain } })]),
          memberships: plain,
        }),
      );
      await open();

      expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Invite members' })).toBeNull();
    });

    it('opens the CreateOrganization modal and closes', async () => {
      const { clerk, navigate } = await renderSwitcher();
      const openCreateOrganization = vi.spyOn(clerk, 'openCreateOrganization').mockImplementation(() => {});
      const user = await open();

      await user.click(await screen.findByRole('button', { name: 'Add organization' }));

      expect(openCreateOrganization).toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      await waitFor(() => expect(popup()).toBeNull());
    });

    it('hands the CreateOrganization modal the portal root the app provides', async () => {
      const container = document.body.appendChild(document.createElement('div'));
      onTestFinished(() => container.remove());
      serveFapi(signedIn());
      const { clerk } = await renderWithClerk(<PortalProvider container={container}>{tree()}</PortalProvider>);
      const openCreateOrganization = vi.spyOn(clerk, 'openCreateOrganization').mockImplementation(() => {});
      const user = await open();

      await user.click(await screen.findByRole('button', { name: 'Add organization' }));

      expect(openCreateOrganization.mock.calls[0]?.[0]?.getContainer?.()).toBe(container);
    });

    it('navigates to create an organization when a URL routes it', async () => {
      const { clerk, navigate } = await renderSwitcher({ createOrganizationUrl: '/new-org' });
      const openCreateOrganization = vi.spyOn(clerk, 'openCreateOrganization').mockImplementation(() => {});
      const user = await open();

      await user.click(await screen.findByRole('button', { name: 'Add organization' }));

      expect(navigate).toHaveBeenCalledWith('/new-org');
      expect(openCreateOrganization).not.toHaveBeenCalled();
      await waitFor(() => expect(popup()).toBeNull());
    });

    it('navigates to manage the account when a URL routes it', async () => {
      const { clerk, navigate } = await renderSwitcher({}, undefined, { userProfileUrl: '/account' });
      const openUserProfile = vi.spyOn(clerk, 'openUserProfile').mockImplementation(() => {});
      const user = await open();

      await openSettings(user, 'Manage account');

      expect(navigate).toHaveBeenCalledWith('/account');
      expect(openUserProfile).not.toHaveBeenCalled();
    });

    it('navigates to manage the organization when a URL routes it', async () => {
      const { clerk, navigate } = await renderSwitcher({}, undefined, { organizationProfileUrl: '/org' });
      const openOrganizationProfile = vi.spyOn(clerk, 'openOrganizationProfile').mockImplementation(() => {});
      const user = await open();

      await openSettings(user, 'Manage organization');

      expect(navigate).toHaveBeenCalledWith('/org');
      expect(openOrganizationProfile).not.toHaveBeenCalled();
    });

    it('sends add-account to the sign-in page', async () => {
      const { navigate } = await renderSwitcher({ signInUrl: '/sign-in' });
      const user = await open();

      const menu = await openAccounts(user);
      await user.click(within(menu).getByRole('menuitem', { name: 'Add account' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/sign-in'));
    });

    it('sends a switched account with a pending task to finish it', async () => {
      const pendingBob = fapiSession({ ...bobSession, status: 'pending', tasks: [{ key: 'choose-organization' }] });
      const { navigate } = await renderSwitcher(
        { signInUrl: '/sign-in' },
        signedIn({ client: fapiClient([aliceSession, pendingBob]) }),
      );
      const user = await open();

      const menu = await openAccounts(user);
      await user.click(within(menu).getByRole('menuitemradio', { name: 'bob@example.com' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/sign-in#/tasks/choose-organization'));
    });

    it('leaves create-organization out for a user who cannot create one', async () => {
      const restricted = fapiUser({ ...alice, create_organization_enabled: false });
      await renderSwitcher(
        {},
        signedIn({ client: fapiClient([fapiSession({ ...aliceSession, user: restricted }), bobSession]) }),
      );
      await open();

      expect(await screen.findByRole('button', { name: 'Other' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add organization' })).toBeNull();
    });
  });

  describe('while an action is in flight', () => {
    it('spins the clicked row and stands every other one down', async () => {
      await renderSwitcher();
      const user = await open();
      await screen.findByRole('button', { name: 'Other' });
      const touch = holdRequests('post', '/v1/client/sessions/:id/touch');

      await user.click(screen.getByRole('button', { name: 'Other' }));

      expect(waiting()).toBe(true);
      expect(signOut()).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('button', { name: 'Switch account' })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('button', { name: 'Invite members' })).toHaveAttribute('aria-disabled', 'true');
      expect(popup()).toBeInTheDocument();

      touch.release();
      await waitFor(() => expect(popup()).toBeNull());
    });

    it('holds the surface on the organization it started with while Clerk navigates after a switch', async () => {
      const { navigate } = await renderSwitcher({
        afterSelectOrganizationUrl: '/org/:id',
        fallback: <output data-testid='fallback'>Loading</output>,
      });
      let arrive: () => void = () => {};
      navigate.mockImplementationOnce(
        () =>
          new Promise<void>(resolve => {
            arrive = resolve;
          }),
      );
      const user = await open();

      await user.click(await screen.findByRole('button', { name: 'Other' }));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/org/org_9'));

      expect(screen.queryByTestId('fallback')).toBeNull();
      expect(current()).toEqual([expect.stringContaining('Acme')]);

      act(() => arrive());
      await waitFor(() => expect(popup()).toBeNull());
    });

    it('stays open, clears busy state and logs the failure when the switch fails', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      await renderSwitcher();
      const user = await open();
      await screen.findByRole('button', { name: 'Other' });
      const touch = holdRequests('post', '/v1/client/sessions/:id/touch');

      await user.click(screen.getByRole('button', { name: 'Other' }));
      expect(waiting()).toBe(true);

      touch.fail('session_touch_failed');

      await waitFor(() => expect(waiting()).toBe(false));
      expect(popup()).toBeInTheDocument();
      expect(signOut()).toBeEnabled();
      expect(log).toHaveBeenCalledWith(
        '[Clerk] User button action failed',
        expect.objectContaining({ errors: [expect.objectContaining({ code: 'session_touch_failed' })] }),
      );
    });

    it('still shows the action when reopened before it settles, and starts no second one', async () => {
      await renderSwitcher();
      await open();
      await screen.findByRole('button', { name: 'Other' });
      const touch = holdRequests('post', '/v1/client/sessions/:id/touch');
      vi.useFakeTimers({ shouldAdvanceTime: true });

      try {
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        const menu = await openAccounts(user);
        await user.click(within(menu).getByRole('menuitemradio', { name: 'bob@example.com' }));
        expect(waiting()).toBe(true);
        await waitFor(() => expect(touch.requests).toHaveLength(1));

        await user.click(trigger());
        await waitFor(() => expect(popup()).toBeNull());

        await act(() => vi.advanceTimersByTimeAsync(400));
        await user.click(trigger());

        expect(popup()).toBeInTheDocument();
        expect(waiting()).toBe(true);

        await user.click(screen.getByRole('button', { name: 'Other' }));
        expect(touch.requests).toHaveLength(1);

        touch.release();
        await waitFor(() => expect(waiting()).toBe(false));
      } finally {
        vi.useRealTimers();
      }
      expect(popup()).toBeInTheDocument();
    });

    it('closes on success even if the popover was dismissed and reopened meanwhile', async () => {
      await renderSwitcher();
      const user = await open();
      await screen.findByRole('button', { name: 'Other' });
      const touch = holdRequests('post', '/v1/client/sessions/:id/touch');

      await user.click(screen.getByRole('button', { name: 'Other' }));
      await user.click(trigger());
      await waitFor(() => expect(popup()).toBeNull());

      await user.click(trigger());
      expect(waiting()).toBe(true);

      touch.release();
      await waitFor(() => expect(popup()).toBeNull());
    });

    it('reopens ready to use after an action that closed it', async () => {
      await renderSwitcher();
      const user = await open();

      await user.click(await screen.findByRole('button', { name: 'Other' }));
      await waitFor(() => expect(popup()).toBeNull());

      await user.click(trigger());

      expect(waiting()).toBe(false);
      expect(signOut()).toBeEnabled();
    });
  });

  it('loads the next page of organizations when the end of the list scrolls into view', async () => {
    const many = Array.from({ length: 15 }, (_, i) => fapiOrganization({ id: `org_p${i + 1}`, name: `Org ${i + 1}` }));
    await renderSwitcher({}, signedIn({ memberships: [fapiMembership(acme), ...many.map(o => fapiMembership(o))] }));
    await open();

    const last = await screen.findByRole('button', { name: 'Org 9' });
    last.scrollIntoView();

    expect(await screen.findByRole('button', { name: 'Org 15' })).toBeInTheDocument();
  });

  it('loads the next page of invitations when the end of the list scrolls into view', async () => {
    const many = Array.from({ length: 15 }, (_, i) =>
      fapiInvitation(`inv_p${i + 1}`, fapiOrganization({ id: `org_i${i + 1}`, name: `Invited ${i + 1}` })),
    );
    await renderSwitcher({}, noOffers({ invitations: many }));
    await open();

    const last = await screen.findByText('Invited 10');
    last.scrollIntoView();

    expect(await screen.findByText('Invited 15')).toBeInTheDocument();
  });

  it('lists the active organization where its page puts it, and lists it once', async () => {
    const many = Array.from({ length: 15 }, (_, i) => fapiOrganization({ id: `org_p${i + 1}`, name: `Org ${i + 1}` }));
    await renderSwitcher({}, signedIn({ memberships: [...many.map(o => fapiMembership(o)), fapiMembership(acme)] }));
    await open();

    const last = await screen.findByRole('button', { name: 'Org 9' });
    expect(reading('Acme', 'Personal account', 'Org 1')).toEqual(['Personal account', 'Org 1']);

    last.scrollIntoView();
    await screen.findByRole('button', { name: 'Org 15' });

    expect(reading('Acme', 'Personal account', 'Org 15')).toEqual(['Personal account', 'Org 15', 'Acme']);
  });

  describe('in user mode', () => {
    it('themes its parts through user-button slots', async () => {
      await renderSwitcher({ mode: 'user' });
      await open();

      for (const slot of ['trigger', 'popover', 'header', 'item', 'group']) {
        expect(document.querySelector(`.cl-user-button-${slot}`)).not.toBeNull();
      }
      expect(document.querySelector('[class*="cl-switcher"]')).toBeNull();
    });

    it('heads the surface with the account, never the active organization', async () => {
      await renderSwitcher({ mode: 'user' });
      await open();

      expect(within(requiredPopup()).getByText('Alice Smith')).toBeInTheDocument();
      expect(within(requiredPopup()).getByText('alice')).toBeInTheDocument();
      expect(within(requiredPopup()).queryByText('Acme')).toBeNull();
    });

    it('drops the identifier line when it would only repeat the name', async () => {
      const nameless = fapiUser({ ...alice, first_name: null, last_name: null });
      await renderSwitcher(
        { mode: 'user' },
        signedIn({ client: fapiClient([fapiSession({ ...aliceSession, user: nameless }), bobSession]) }),
      );
      await open();

      expect(within(requiredPopup()).getAllByText('alice')).toHaveLength(1);
    });

    it('lists no organizations and offers no way to make one', async () => {
      await renderSwitcher({ mode: 'user' });
      await open();

      expect(screen.queryByText('Personal account')).toBeNull();
      expect(screen.queryByText('Gamma')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Add organization' })).toBeNull();
    });

    it('manages the account from its settings row, and signs out at the foot', async () => {
      const { clerk } = await renderSwitcher({ mode: 'user' });
      const openUserProfile = vi.spyOn(clerk, 'openUserProfile').mockImplementation(() => {});
      const user = await open();

      expect(
        within(requiredPopup().querySelector('.cl-user-button-header') ?? requiredPopup()).queryAllByRole('button'),
      ).toEqual([]);
      expect(reading('Settings', 'Switch account', 'Sign out')).toEqual(['Settings', 'Switch account', 'Sign out']);
      expect(screen.queryByRole('button', { name: 'Invite members' })).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Settings' }));
      expect(screen.queryByRole('menu')).toBeNull();
      expect(openUserProfile).toHaveBeenCalled();
    });

    it('lists every account in the flyout, then the way to add one, then signing out of them all', async () => {
      await renderSwitcher({ mode: 'user' });
      const user = await open();

      const items = Array.from(
        (await openAccounts(user)).querySelectorAll('[role="menuitemradio"], [role="menuitem"]'),
      );

      expect(items).toHaveLength(4);
      expect(items[0]).toHaveAccessibleName('alice');
      expect(items[1]).toHaveAccessibleName('bob@example.com');
      expect(items[2]).toHaveAccessibleName('Add account');
      expect(items[3]).toHaveAccessibleName('Sign out of all accounts');
    });
  });

  describe('in combined mode', () => {
    it('themes its parts through switcher slots', async () => {
      await renderSwitcher();
      await openWithList();

      for (const slot of ['trigger', 'trigger-label', 'popover', 'header', 'item', 'group', 'separator']) {
        expect(document.querySelector(`.cl-switcher-${slot}`)).not.toBeNull();
      }
      expect(document.querySelector('[class*="cl-user-button"]')).toBeNull();
    });

    it('keeps its switcher slots when the instance has organizations disabled', async () => {
      await renderSwitcher(
        {},
        signedIn({ environment: fapiEnvironment({ organization_settings: { enabled: false } }) }),
      );
      await open();

      for (const slot of ['trigger', 'popover', 'header', 'item']) {
        expect(document.querySelector(`.cl-switcher-${slot}`)).not.toBeNull();
      }
      expect(document.querySelector('[class*="cl-user-button"]')).toBeNull();
    });

    it('heads the surface with the active organization, the account beside its name, managing both', async () => {
      const { clerk } = await renderSwitcher();
      const openOrganizationProfile = vi.spyOn(clerk, 'openOrganizationProfile').mockImplementation(() => {});

      expect(trigger()).toHaveAccessibleName('Open account menu for Alice Smith');
      const user = await open();

      const header = requiredPopup().querySelector('.cl-switcher-header');
      expect(header?.querySelector('.cl-switcher-header-title')).toHaveTextContent(/^Acme$/);
      expect(within(header ?? requiredPopup()).getByText('Alice Smith')).toBeInTheDocument();
      expect(header?.querySelector('.cl-switcher-header-description')).toHaveTextContent(/^alice.* · Member$/);
      expect(header?.querySelector('[data-shape]')).toHaveAttribute('data-shape', 'square');
      expect(header?.querySelector('.cl-switcher-header-title-badge [data-shape]')).toHaveAttribute(
        'data-shape',
        'circle',
      );
      expect(header?.querySelector('.cl-switcher-avatar-badge')).toBeNull();
      expect(within(header ?? requiredPopup()).queryAllByRole('button')).toEqual([]);
      expect(reading('Add organization', 'Settings', 'Invite members', 'Switch account', 'Sign out')).toEqual([
        'Add organization',
        'Settings',
        'Invite members',
        'Switch account',
        'Sign out',
      ]);
      await openSettings(user, 'Manage organization');
      expect(openOrganizationProfile).toHaveBeenCalled();
    });

    it('keeps the identifier beneath the organization even when it is all that names the account', async () => {
      const nameless = fapiUser({ ...alice, first_name: null, last_name: null });
      await renderSwitcher({}, signedIn({ client: fapiClient([fapiSession({ ...aliceSession, user: nameless })]) }));

      expect(trigger()).toHaveAccessibleName('Open account menu for alice');
      await open();

      expect(requiredPopup().querySelector('.cl-switcher-header-title')).toHaveTextContent('Acme');
      expect(requiredPopup().querySelector('.cl-switcher-header-description')).toHaveTextContent('alice');
    });

    it('truncates a long identifier before the role and shows the whole line in a tooltip', async () => {
      const username = 'alice-smith-of-the-platform-infrastructure-and-reliability-engineering-team';
      const longNamed = fapiUser({ ...alice, username });
      await renderSwitcher({}, signedIn({ client: fapiClient([fapiSession({ ...aliceSession, user: longNamed })]) }));
      const user = await open();

      const header = requiredPopup().querySelector('.cl-switcher-header') ?? requiredPopup();
      const role = within(header as HTMLElement).getByText('· Member');
      expect(role.scrollWidth).toBe(role.clientWidth);
      expect(role.getBoundingClientRect().right).toBeLessThanOrEqual(header.getBoundingClientRect().right);

      await user.hover(role);
      expect(await screen.findByRole('tooltip')).toHaveTextContent(`${username} · Member`);
    });

    it('trails the foot with sign-out, behind the flyout of accounts', async () => {
      await renderSwitcher();
      await open();

      expect(reading('Switch account', 'Add account', 'Sign out', 'Sign out of all accounts')).toEqual([
        'Switch account',
        'Sign out',
      ]);
    });

    it('trails the organizations with create-organization', async () => {
      await renderSwitcher({}, noOffers());
      await openWithList();

      expect(reading('Personal account', 'Acme', 'Other', 'Add organization').at(-1)).toBe('Add organization');
    });

    it('opens the flyout of accounts beside the surface when it sits at the foot of the viewport', async () => {
      await page.viewport(1280, 720);
      onTestFinished(() => page.viewport(414, 896));
      const carol = fapiUser({
        id: 'user_3',
        first_name: 'Carol',
        email_addresses: [fapiEmailAddress({ id: 'idn_carol', email_address: 'carol@example.com' })],
      });
      await renderSwitcher(
        {},
        signedIn({ client: fapiClient([aliceSession, bobSession, fapiSession({ id: 'sess_3', user: carol })]) }),
      );
      Object.assign(host().style, { position: 'fixed', left: '8px', bottom: '8px' });
      const user = await open();

      const menu = await openAccounts(user);

      const row = screen.getByRole('button', { name: 'Switch account' }).getBoundingClientRect();
      const flyout = menu.getBoundingClientRect();
      expect(flyout.left).toBeGreaterThanOrEqual(row.right);
      expect(flyout.bottom).toBeLessThanOrEqual(window.innerHeight);
    });

    it('marks the account it is already on in the flyout', async () => {
      await renderSwitcher();
      const user = await open();

      const menu = await openAccounts(user);

      expect(within(menu).getByRole('group', { name: 'Switch account' })).toBeInTheDocument();
      expect(within(menu).getByRole('menuitemradio', { name: 'alice' })).toHaveAttribute('aria-checked', 'true');
      expect(within(menu).getByRole('menuitemradio', { name: 'bob@example.com' })).toHaveAttribute(
        'aria-checked',
        'false',
      );
      expect(within(menu).getByRole('menuitem', { name: 'Add account' })).toBeInTheDocument();
      expect(within(menu).getByRole('menuitem', { name: 'Sign out of all accounts' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add account' })).toBeNull();
    });

    it('takes add-account at the foot where there is no second account', async () => {
      await renderSwitcher({}, alone());
      await open();

      expect(screen.queryByRole('button', { name: 'Switch account' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Sign out of all accounts' })).toBeNull();
      expect(reading('Switch account', 'Add account', 'Sign out of all accounts')).toEqual(['Add account']);
    });

    it('heads an account with no organizations with the account alone', async () => {
      const loner = fapiUser({ ...alice, organization_memberships: [] });
      await renderSwitcher(
        {},
        noOffers({ memberships: [], client: fapiClient([fapiSession({ id: 'sess_1', user: loner }), bobSession]) }),
      );
      await open();

      expect(within(requiredPopup()).getByText('Alice Smith')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
      expect(screen.queryByText('Personal account')).toBeNull();
    });
  });

  describe('naming the account', () => {
    const phone = fapiPhoneNumber({ id: 'idn_phone', phone_number: '+15550100' });
    const wallet: Web3WalletJSON = {
      object: 'web3_wallet',
      id: 'idn_wallet',
      web3_wallet: '0xabc',
      verification: null,
    };
    const noEmail = { username: null, email_addresses: [], primary_email_address_id: null };

    const signedInAs = (overrides: Partial<UserJSON>) =>
      signedIn({ client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ ...alice, ...overrides }) })]) });

    it.each([
      ['first and last name', {}, 'Alice Smith'],
      ['username', { first_name: null, last_name: null }, 'alice'],
      ['email address', { first_name: null, last_name: null, username: null }, 'alice@example.com'],
    ])('names it by its %s', async (_source, overrides, name) => {
      await renderSwitcher({ mode: 'user' }, signedInAs(overrides));

      expect(trigger()).toHaveAccessibleName(`Open account menu for ${name}`);
    });

    it.each([
      ['username', {}, 'alice'],
      ['email address', { username: null }, 'alice@example.com'],
      ['phone number', { ...noEmail, phone_numbers: [phone], primary_phone_number_id: 'idn_phone' }, '+15550100'],
      ['web3 wallet', { ...noEmail, web3_wallets: [wallet], primary_web3_wallet_id: 'idn_wallet' }, '0xabc'],
    ])('identifies it by its %s', async (_source, overrides, identifier) => {
      await renderSwitcher({}, signedInAs(overrides));
      await open();

      expect(within(requiredPopup()).getByText(identifier)).toBeInTheDocument();
    });
  });

  describe('the organization list', () => {
    it('lists the organizations held in the order they come, then the invitations, then the suggestions', async () => {
      await renderSwitcher({}, signedIn({ memberships: [fapiMembership(other), fapiMembership(acme)] }));
      await openWithList();

      expect(reading('Gamma', 'Beta', 'Personal account', 'Acme', 'Other')).toEqual([
        'Personal account',
        'Other',
        'Acme',
        'Gamma',
        'Beta',
      ]);
    });

    it('names the active organization as the current one', async () => {
      await renderSwitcher();
      await openWithList();

      expect(current()).toEqual([expect.stringContaining('Acme')]);
    });

    it('checks the personal account, and offers no switch to it, where it is active', async () => {
      await renderSwitcher({}, signedIn({ client: fapiClient([personalSession, bobSession]) }));
      await openWithList();

      expect(current()).toEqual([expect.stringContaining('Personal account')]);
      expect(screen.queryByRole('button', { name: 'Personal account' })).toBeNull();
    });

    it('describes each offer by the organization it acts on', async () => {
      await renderSwitcher();
      await openWithList();

      expect(screen.getByRole('button', { name: 'Accept' })).toHaveAccessibleDescription('Gamma');
      expect(screen.getByRole('button', { name: 'Join' })).toHaveAccessibleDescription('Beta');
    });

    it('lists an invitation for an account that holds nothing else', async () => {
      const loner = fapiUser({ ...alice, organization_memberships: [] });
      await renderSwitcher(
        {},
        signedIn({
          memberships: [],
          suggestions: [],
          client: fapiClient([fapiSession({ id: 'sess_1', user: loner })]),
        }),
      );
      await open();

      expect(await screen.findByRole('button', { name: 'Accept' })).toBeInTheDocument();
      expect(reading('Gamma', 'Personal account')).toEqual(['Personal account', 'Gamma']);
    });

    it('reports an accepted suggestion instead of offering to join it again', async () => {
      await renderSwitcher({}, noOffers({ suggestions: [fapiSuggestion('sug_1', beta, { status: 'accepted' })] }));
      await openWithList();

      expect(screen.queryByRole('button', { name: 'Join' })).toBeNull();
      expect(reading('Beta', 'Requested')).toEqual(['Beta', 'Requested']);
    });

    it('lists an accepted invitation once, as an organization to switch to', async () => {
      await renderSwitcher({}, noOffers({ invitations: [fapiInvitation('inv_1', gamma)] }));
      const user = await openWithList();

      await user.click(screen.getByRole('button', { name: 'Accept' }));

      expect(await screen.findByRole('button', { name: 'Gamma' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
      expect(reading('Gamma')).toEqual(['Gamma']);
    });

    it('holds every row behind one placeholder until the first page lands', async () => {
      serveFapi(signedIn());
      const invitations = holdRequests('get', '/v1/me/organization_invitations');
      await renderWithClerk(tree());
      await open();

      expect(await screen.findByText('Loading organizations…')).toBeInTheDocument();
      expect(reading('Personal account', 'Other')).toEqual([]);
      expect(requiredPopup().querySelector('.cl-switcher-header-title')).toHaveTextContent('Acme');

      invitations.release();
      await waitFor(() => expect(screen.queryByText('Loading organizations…')).toBeNull());
      expect(reading('Personal account', 'Other')).toEqual(['Personal account', 'Other']);
    });
  });

  describe('the custom rows', () => {
    const terms = { id: 'terms', label: 'Terms of service', onClick: () => {} };
    const support = { id: 'support', label: 'Support', href: '/support' };
    const group = (name: string) =>
      screen.getByRole(name === 'Support' ? 'link' : 'button', { name }).closest('.cl-switcher-group');

    it('follow Settings and Invite members in their group, above the foot', async () => {
      await renderSwitcher({ customMenuItems: [terms, support] });
      await open();

      expect(
        reading('Settings', 'Invite members', 'Terms of service', 'Support', 'Switch account', 'Sign out'),
      ).toEqual(['Settings', 'Invite members', 'Terms of service', 'Support', 'Switch account', 'Sign out']);
      expect(group('Terms of service')).toBe(group('Settings'));
      expect(group('Switch account')).not.toBe(group('Settings'));
      expect(screen.getByRole('link', { name: 'Support' })).toHaveAttribute('href', '/support');
    });

    it('renders the icon a custom row brings', async () => {
      await renderSwitcher({ customMenuItems: [{ ...terms, icon: <svg data-testid='glyph' /> }] });
      await open();

      expect(screen.getByTestId('glyph')).toBeInTheDocument();
    });

    it('orders the group by the ids it is given, leaving the foot as it is', async () => {
      await renderSwitcher({
        customMenuItems: [terms, support],
        menuItemOrder: ['support', 'inviteMembers', 'signOut', 'nonsense'],
      });
      await open();

      expect(
        reading('Settings', 'Invite members', 'Terms of service', 'Support', 'Switch account', 'Sign out'),
      ).toEqual(['Support', 'Invite members', 'Settings', 'Terms of service', 'Switch account', 'Sign out']);
    });

    it('replaces the built-in row whose id one takes, in its place', async () => {
      const appSettings = { id: 'settings', label: 'App settings', onClick: () => {} };
      await renderSwitcher({ customMenuItems: [terms, appSettings] });
      await open();

      expect(reading('Settings', 'App settings', 'Invite members', 'Terms of service')).toEqual([
        'App settings',
        'Invite members',
        'Terms of service',
      ]);
    });

    it('keeps a row whose id names a built-in the mode does not show', async () => {
      const invite = { id: 'inviteMembers', label: 'Invite teammates', onClick: () => {} };
      await renderSwitcher({ customMenuItems: [invite] }, signedIn({ client: fapiClient([personalSession]) }));
      await open();

      expect(reading('Settings', 'Invite teammates')).toEqual(['Settings', 'Invite teammates']);
    });

    it('places a replacing row by the id it took', async () => {
      const appSettings = { id: 'settings', label: 'App settings', onClick: () => {} };
      await renderSwitcher({ customMenuItems: [terms, appSettings], menuItemOrder: ['terms', 'inviteMembers'] });
      await open();

      expect(reading('App settings', 'Invite members', 'Terms of service')).toEqual([
        'Terms of service',
        'Invite members',
        'App settings',
      ]);
    });

    it('signs the popup with Clerk where the instance is branded', async () => {
      await renderSwitcher({}, signedIn({ environment: fapiEnvironment({ display_config: { branded: true } }) }));
      await open();

      expect(within(requiredPopup()).getByRole('link', { name: 'Clerk' })).toBeInTheDocument();
    });

    it('carries no mark where the instance is unbranded', async () => {
      await renderSwitcher();
      await open();

      expect(within(requiredPopup()).queryByRole('link', { name: 'Clerk' })).toBeNull();
    });
  });

  describe('while an action is in flight, beside the busy row', () => {
    it.each(['Other', 'Personal account', 'Sign out'])(
      'holds "%s" in place, aria-disabled and still focusable',
      async label => {
        await renderSwitcher({}, noOffers());
        const user = await openWithList();
        const before = screen.getByRole('button', { name: label });
        const touch = holdRequests('post', '/v1/client/sessions/:id/touch');

        await openAccounts(user).then(menu =>
          user.click(within(menu).getByRole('menuitemradio', { name: 'bob@example.com' })),
        );

        const after = screen.getByRole('button', { name: label });
        expect(after).toBe(before);
        expect(after).toHaveAttribute('aria-disabled', 'true');
        expect(after).toBeEnabled();

        touch.release();
        await waitFor(() => expect(waiting()).toBe(false));
      },
    );

    it('reports the switch on the row that owns it, and nothing on the rows beside it', async () => {
      await renderSwitcher({}, noOffers());
      const user = await openWithList();
      const touch = holdRequests('post', '/v1/client/sessions/:id/touch');

      await user.click(screen.getByRole('button', { name: 'Other' }));

      const busy = screen.getByRole('button', { name: 'Other' });
      expect(busy).toHaveAttribute('aria-busy', 'true');
      expect(within(busy).getByRole('progressbar')).toHaveAccessibleName('pending');
      const idle = screen.getByRole('button', { name: 'Personal account' });
      expect(idle).not.toHaveAttribute('aria-busy');
      expect(within(idle).queryByRole('progressbar')).toBeNull();
      expect(signOut()).toHaveAttribute('aria-disabled', 'true');

      touch.release();
      await waitFor(() => expect(popup()).toBeNull());
    });

    it('stands a custom action down but leaves a custom link followable', async () => {
      const onClick = vi.fn();
      await renderSwitcher(
        {
          customMenuItems: [
            { id: 'terms', label: 'Terms of service', onClick },
            { id: 'support', label: 'Support', href: '/support' },
          ],
        },
        noOffers(),
      );
      const user = await openWithList();
      const touch = holdRequests('post', '/v1/client/sessions/:id/touch');

      await user.click(screen.getByRole('button', { name: 'Other' }));

      const action = screen.getByRole('button', { name: 'Terms of service' });
      expect(action).toHaveAttribute('aria-disabled', 'true');
      await user.click(action);
      expect(onClick).not.toHaveBeenCalled();
      expect(screen.getByRole('link', { name: 'Support' })).toHaveAttribute('href', '/support');

      touch.release();
      await waitFor(() => expect(popup()).toBeNull());
    });
  });

  describe('the trigger', () => {
    it.each([
      [{ mode: 'combined' }, 'Acme'],
      [{ mode: 'user' }, 'Alice Smith'],
    ] as const)('with %o names %s beside the avatar', async (props, name) => {
      await renderSwitcher(props);

      expect(within(trigger()).getByText(name)).toBeInTheDocument();
      expect(popup()).toBeNull();
    });

    it('names the active organization over the account, badged with it, and opens as the account', async () => {
      await renderSwitcher();

      expect(trigger()).toHaveAccessibleName('Open account menu for Alice Smith');
      expect(trigger()).toHaveAttribute('data-variant', 'full');
      expect(trigger().querySelector('.cl-switcher-trigger-label')).toHaveTextContent(/^Acme$/);
      expect(trigger().querySelector('.cl-switcher-trigger-description')).toHaveTextContent(/^Alice Smith$/);
      expect(within(trigger()).queryByText('alice')).toBeNull();
      expect(trigger().querySelector('.cl-switcher-avatar > [data-shape]')).toHaveAttribute('data-shape', 'square');
      expect(trigger().querySelector('.cl-switcher-avatar-badge > [data-shape]')).toHaveAttribute(
        'data-shape',
        'circle',
      );
    });

    it('drops the account badge from a condensed trigger', async () => {
      await renderSwitcher({ triggerVariant: 'condensed' });

      expect(trigger()).toHaveAttribute('data-variant', 'condensed');
      expect(within(trigger()).getByText('Acme')).toBeInTheDocument();
      expect(trigger().querySelector('.cl-switcher-avatar-badge')).toBeNull();
    });

    it('leads a full trigger with the account alone when no organization is active', async () => {
      await renderSwitcher({}, signedIn({ client: fapiClient([personalSession]) }));

      expect(trigger()).toHaveAttribute('data-variant', 'full');
      expect(within(trigger()).getByText('Alice Smith')).toBeInTheDocument();
      expect(trigger().querySelector('[data-shape]')).toHaveAttribute('data-shape', 'circle');
      expect(trigger().querySelector('.cl-switcher-avatar-badge')).toBeNull();
    });

    it('keeps the condensed trigger in user mode', async () => {
      const props: SwitcherProps = { mode: 'user' };
      Object.assign(props, { triggerVariant: 'full' });
      await renderSwitcher(props);

      expect(trigger()).toHaveAttribute('data-variant', 'condensed');
    });

    it('shows the organization alone, badged with the account, when the label is off', async () => {
      await renderSwitcher({ showTriggerLabel: false });

      expect(trigger()).toHaveAccessibleName('Open account menu for Alice Smith');
      expect(trigger().querySelector('.cl-switcher-trigger-label')).toBeNull();
      expect(trigger().querySelector('.cl-switcher-avatar > [data-shape]')).toHaveAttribute('data-shape', 'square');
      expect(trigger().querySelector('.cl-switcher-avatar-badge > [data-shape]')).toHaveAttribute(
        'data-shape',
        'circle',
      );
    });

    it('names no organization beneath the account in user mode', async () => {
      await renderSwitcher({ mode: 'user' });

      expect(within(trigger()).queryByText('Acme')).toBeNull();
    });

    it('still names the account in user mode where personal is hidden and none is active', async () => {
      const props: SwitcherProps = { mode: 'user' };
      Object.assign(props, { hidePersonal: true });
      await renderSwitcher(props, signedIn({ client: fapiClient([personalSession]) }));

      expect(within(trigger()).getByText('Alice Smith')).toBeInTheDocument();
    });

    it('renders the avatar alone when the label is off', async () => {
      await renderSwitcher({ mode: 'user', showTriggerLabel: false });

      expect(trigger()).toHaveAccessibleName('Open account menu for Alice Smith');
      expect(within(trigger()).queryByText('Alice Smith')).toBeNull();
    });

    it('names the active organization before its membership list has loaded', async () => {
      serveFapi(signedIn());
      const memberships = holdRequests('get', '/v1/me/organization_memberships');
      await renderWithClerk(tree());

      expect(within(trigger()).getByText('Acme')).toBeInTheDocument();
      await userEvent.setup().click(trigger());
      expect(within(requiredPopup()).getByRole('button', { name: 'Invite members' })).toBeInTheDocument();

      memberships.release();
      await waitFor(() => expect(screen.queryByText('Loading organizations…')).toBeNull());
    });
  });

  describe('with user priority', () => {
    it('heads the surface with the account, marked with the active organization, managing both', async () => {
      const { clerk } = await renderSwitcher({ modePriority: 'user' });
      const openOrganizationProfile = vi.spyOn(clerk, 'openOrganizationProfile').mockImplementation(() => {});

      expect(trigger()).toHaveAccessibleName('Open account menu for Alice Smith');
      const user = await open();

      const header = requiredPopup().querySelector('.cl-switcher-header');
      expect(header?.querySelector('.cl-switcher-header-title')).toHaveTextContent(/^Alice Smith$/);
      expect(within(header ?? requiredPopup()).getByText('Acme')).toBeInTheDocument();
      expect(header?.querySelector('.cl-switcher-header-description')).toHaveTextContent(/^alice.* · Member$/);
      expect(header?.querySelector('[data-shape]')).toHaveAttribute('data-shape', 'circle');
      expect(header?.querySelector('.cl-switcher-header-title-badge [data-shape]')).toHaveAttribute(
        'data-shape',
        'square',
      );
      expect(reading('Add organization', 'Settings', 'Invite members', 'Switch account', 'Sign out')).toEqual([
        'Add organization',
        'Settings',
        'Invite members',
        'Switch account',
        'Sign out',
      ]);
      await openSettings(user, 'Manage organization');
      expect(openOrganizationProfile).toHaveBeenCalled();
    });

    it('drops the identifier from beneath the account when it is all that names the account', async () => {
      const nameless = fapiUser({ ...alice, first_name: null, last_name: null });
      await renderSwitcher(
        { modePriority: 'user' },
        signedIn({ client: fapiClient([fapiSession({ ...aliceSession, user: nameless })]) }),
      );
      await open();

      expect(requiredPopup().querySelector('.cl-switcher-header-title')).toHaveTextContent(/^alice$/);
      expect(requiredPopup().querySelector('.cl-switcher-header-description')).toHaveTextContent(/^Member$/);
    });

    it('names the account over the active organization on a full trigger, badged with it', async () => {
      await renderSwitcher({ modePriority: 'user' });

      expect(trigger().querySelector('.cl-switcher-trigger-label')).toHaveTextContent('Alice Smith');
      expect(trigger().querySelector('.cl-switcher-trigger-description')).toHaveTextContent('Acme');
      expect(trigger().querySelector('.cl-switcher-avatar > [data-shape]')).toHaveAttribute('data-shape', 'circle');
      expect(trigger().querySelector('.cl-switcher-avatar-badge > [data-shape]')).toHaveAttribute(
        'data-shape',
        'square',
      );
    });

    it('names the account alone on a condensed trigger', async () => {
      await renderSwitcher({ modePriority: 'user', triggerVariant: 'condensed' });

      expect(trigger().querySelector('.cl-switcher-trigger-label')).toHaveTextContent('Alice Smith');
      expect(within(trigger()).queryByText('Acme')).toBeNull();
      expect(trigger().querySelector('[data-shape]')).toHaveAttribute('data-shape', 'circle');
      expect(trigger().querySelector('.cl-switcher-avatar-badge')).toBeNull();
    });

    it('shows the account alone, badged with the active organization, when the label is off', async () => {
      await renderSwitcher({ modePriority: 'user', showTriggerLabel: false });

      expect(trigger()).toHaveAccessibleName('Open account menu for Alice Smith');
      expect(trigger().querySelector('.cl-switcher-trigger-label')).toBeNull();
      expect(trigger().querySelector('.cl-switcher-avatar > [data-shape]')).toHaveAttribute('data-shape', 'circle');
      expect(trigger().querySelector('.cl-switcher-avatar-badge > [data-shape]')).toHaveAttribute(
        'data-shape',
        'square',
      );
    });

    it('rings the account avatar instead of the trigger when the label is off', async () => {
      await renderSwitcher({ modePriority: 'user', showTriggerLabel: false });
      const user = userEvent.setup();

      await user.tab();

      expect(trigger()).toHaveFocus();
      expect(trigger().matches(':focus-visible')).toBe(true);
      const ring = trigger().querySelector('.cl-switcher-avatar > :nth-child(2)');
      expect(getComputedStyle(trigger()).outlineStyle).toBe('none');
      expect(ring ? getComputedStyle(ring).outlineStyle : undefined).toBe('solid');
    });

    it('rings the organization avatar instead of the trigger when the label is off', async () => {
      await renderSwitcher({ showTriggerLabel: false });
      const user = userEvent.setup();

      await user.tab();

      expect(trigger()).toHaveFocus();
      expect(trigger().matches(':focus-visible')).toBe(true);
      const ring = trigger().querySelector('.cl-switcher-avatar > :nth-child(2)');
      expect(getComputedStyle(trigger()).outlineStyle).toBe('none');
      expect(ring ? getComputedStyle(ring).outlineStyle : undefined).toBe('solid');
    });

    it('leads with the account alone where no organization is active', async () => {
      await renderSwitcher({ modePriority: 'user' }, signedIn({ client: fapiClient([personalSession]) }));

      expect(within(trigger()).getByText('Alice Smith')).toBeInTheDocument();
      expect(trigger().querySelector('.cl-switcher-trigger-description')).toBeNull();
      expect(trigger().querySelector('.cl-switcher-avatar-badge')).toBeNull();
    });

    it("names the active organization's plan beside it, beneath the account, on a full trigger", async () => {
      const triggerBadge = vi.fn(({ kind, id }: { kind: string; id: string }) =>
        Promise.resolve({ id: 'pro', label: `${kind}:${id}` }),
      );
      await renderSwitcher({ modePriority: 'user', triggerBadge });

      await waitFor(() =>
        expect(trigger().querySelector('.cl-switcher-trigger-description')).toHaveTextContent(
          /^Acme · organization:org_1$/,
        ),
      );
      expect(triggerBadge).toHaveBeenCalledWith({ kind: 'organization', id: 'org_1' });
      expect(trigger().querySelector('.cl-switcher-trigger-label')).toHaveTextContent('Alice Smith');
      expect(trigger().querySelector('.cl-badge')).toBeNull();
    });

    it("shows the active organization's plan as a badge beside the account on a condensed trigger", async () => {
      const triggerBadge = vi.fn(({ kind, id }: { kind: string; id: string }) =>
        Promise.resolve({ id: 'pro', label: `${kind}:${id}` }),
      );
      await renderSwitcher({ modePriority: 'user', triggerVariant: 'condensed', triggerBadge });

      await waitFor(() => expect(within(trigger()).getByText('organization:org_1')).toBeInTheDocument());
      expect(triggerBadge).toHaveBeenCalledWith({ kind: 'organization', id: 'org_1' });
      expect(within(trigger()).getByText('organization:org_1').closest('.cl-badge')).toHaveAttribute(
        'data-badge-id',
        'pro',
      );
      expect(trigger().querySelector('.cl-switcher-trigger-label')).toHaveTextContent('Alice Smith');
    });
  });
});

describe('Switcher custom trigger badges', () => {
  it.each([
    {
      props: { mode: 'combined', triggerVariant: 'condensed' },
      seed: signedIn(),
      badge: 'organization:org_1',
      name: 'Acme',
    },
    { props: { mode: 'user' }, seed: signedIn(), badge: 'user:user_1', name: 'Alice Smith' },
    {
      props: { mode: 'combined', triggerVariant: 'condensed' },
      seed: signedIn({ client: fapiClient([personalSession]) }),
      badge: 'user:user_1',
      name: 'Alice Smith',
    },
  ] as const)('shows a badge for the displayed identity as $badge', async ({ props, seed, badge, name }) => {
    await renderSwitcher(
      { ...props, triggerBadge: ({ kind, id }) => Promise.resolve({ id: 'pro', label: `${kind}:${id}` }) },
      seed,
    );

    await waitFor(() => expect(within(trigger()).getByText(badge)).toBeInTheDocument());
    expect(within(trigger()).getByText(badge).closest('.cl-badge')).toHaveAttribute('data-badge-id', 'pro');
    expect(within(trigger()).getByText(name)).toBeInTheDocument();
    expect(trigger()).toHaveAccessibleName('Open account menu for Alice Smith');
    await open();
    expect(within(requiredPopup()).queryByText(badge)).toBeNull();
  });

  it.each([
    { seed: signedIn(), line: /^Alice Smith · organization:org_1$/, name: 'Acme' },
    { seed: signedIn({ client: fapiClient([personalSession]) }), line: /^user:user_1$/, name: 'Alice Smith' },
  ])('names the plan beneath $name on a full trigger, in place of the badge', async ({ seed, line, name }) => {
    await renderSwitcher(
      { triggerBadge: ({ kind, id }) => Promise.resolve({ id: 'pro', label: `${kind}:${id}` }) },
      seed,
    );

    await waitFor(() => expect(trigger().querySelector('.cl-switcher-trigger-description')).toHaveTextContent(line));
    expect(trigger().querySelector('.cl-switcher-trigger-label')).toHaveTextContent(name);
    expect(trigger().querySelector('.cl-badge')).toBeNull();
  });

  it('hides the badge while pending and for null without changing the name', async () => {
    const badge = deferred<{ id: string; label: string } | null>();
    const triggerBadge = vi.fn(({ id }: { id: string }) => (id === 'org_1' ? badge.promise : Promise.resolve(null)));
    const { clerk } = await renderSwitcher({ triggerBadge });

    expect(trigger()).toHaveTextContent('Acme');
    expect(trigger()).not.toHaveTextContent('Pro plan');
    await act(() => badge.resolve({ id: 'pro', label: 'Pro plan' }));
    await waitFor(() => expect(within(trigger()).getByText(/Pro plan/)).toBeInTheDocument());
    expect(within(trigger()).getByText('Acme')).toBeInTheDocument();

    await act(() => clerk.setActive({ organization: 'org_9' }));
    await waitFor(() => expect(triggerBadge).toHaveBeenCalledWith({ kind: 'organization', id: 'org_9' }));
    expect(trigger()).not.toHaveTextContent('Pro plan');
    expect(within(trigger()).getByText('Other')).toBeInTheDocument();
  });

  it('discards the previous workspace badge after switching organizations', async () => {
    const first = deferred<{ id: string; label: string } | null>();
    const triggerBadge = vi.fn(async ({ id }: { id: string }) =>
      id === 'org_1' ? first.promise : { id: 'other', label: 'Other plan' },
    );
    const { clerk } = await renderSwitcher({ triggerVariant: 'condensed', triggerBadge });
    await waitFor(() => expect(triggerBadge).toHaveBeenCalledWith({ kind: 'organization', id: 'org_1' }));

    await act(() => clerk.setActive({ organization: 'org_9' }));
    await waitFor(() => expect(within(trigger()).getByText('Other plan')).toBeInTheDocument());
    await act(() => first.resolve({ id: 'previous', label: 'Previous plan' }));
    expect(within(trigger()).getByText('Other')).toBeInTheDocument();
    expect(within(trigger()).getByText('Other plan').closest('.cl-badge')).toHaveAttribute('data-badge-id', 'other');
    expect(trigger()).not.toHaveTextContent('Previous plan');
  });

  it('shows a badge once a new callback returns one for the same organization', async () => {
    const { rerender } = await renderSwitcher({ triggerBadge: () => Promise.resolve(null) });
    await act(() => Promise.resolve());
    expect(trigger()).not.toHaveTextContent('Pro plan');

    rerender(tree({ triggerBadge: () => Promise.resolve({ id: 'pro', label: 'Pro plan' }) }));

    await waitFor(() => expect(within(trigger()).getByText(/Pro plan/)).toBeInTheDocument());
  });

  it('keeps the previous badge until a new callback resolves for the same organization', async () => {
    const { rerender } = await renderSwitcher({
      triggerBadge: () => Promise.resolve({ id: 'pro', label: 'Pro plan' }),
    });
    await waitFor(() => expect(within(trigger()).getByText(/Pro plan/)).toBeInTheDocument());

    const next = deferred<{ id: string; label: string } | null>();
    rerender(tree({ triggerBadge: () => next.promise }));
    await act(() => Promise.resolve());
    expect(within(trigger()).getByText(/Pro plan/)).toBeInTheDocument();

    await act(() => next.resolve({ id: 'enterprise', label: 'Enterprise plan' }));
    await waitFor(() => expect(within(trigger()).getByText(/Enterprise plan/)).toBeInTheDocument());
    expect(trigger()).not.toHaveTextContent('Pro plan');
  });

  it('keeps the badge mounted when opened with an inline callback', async () => {
    const calls = vi.fn();
    const inline = () => {
      calls();
      return Promise.resolve({ id: 'enterprise', label: 'Enterprise plan' });
    };
    const { rerender } = await renderSwitcher({ triggerBadge: () => inline() });
    await waitFor(() => expect(within(trigger()).getByText(/Enterprise plan/)).toBeInTheDocument());

    let dropped = false;
    const observer = new MutationObserver(() => {
      dropped ||= !trigger().textContent?.includes('Enterprise plan');
    });
    observer.observe(trigger(), { childList: true, subtree: true, characterData: true });
    onTestFinished(() => observer.disconnect());

    await open();
    rerender(tree({ triggerBadge: () => inline() }));
    expect(within(trigger()).getByText(/Enterprise plan/)).toBeInTheDocument();
    await waitFor(() => expect(calls).toHaveBeenCalledTimes(2));
    await act(() => Promise.resolve());

    expect(dropped).toBe(false);
  });

  it('hides the badge for false or on failure', async () => {
    const triggerBadge = vi.fn(({ id }: { id: string }) =>
      id === 'org_1'
        ? Promise.resolve({ id: 'pro', label: 'Pro plan' })
        : Promise.reject(new Error('Plan unavailable')),
    );
    const { clerk, rerender } = await renderSwitcher({ triggerBadge });
    await waitFor(() => expect(within(trigger()).getByText(/Pro plan/)).toBeInTheDocument());

    rerender(tree({ triggerBadge: false }));
    expect(trigger()).not.toHaveTextContent('Pro plan');
    expect(within(trigger()).getByText('Acme')).toBeInTheDocument();

    rerender(tree({ triggerBadge }));
    await waitFor(() => expect(within(trigger()).getByText(/Pro plan/)).toBeInTheDocument());

    await act(() => clerk.setActive({ organization: 'org_9' }));
    await waitFor(() => expect(triggerBadge).toHaveBeenCalledWith({ kind: 'organization', id: 'org_9' }));
    expect(trigger()).not.toHaveTextContent('Pro plan');
    expect(within(trigger()).getByText('Other')).toBeInTheDocument();
  });

  it.each([
    { props: {}, seed: signedIn(), name: 'Acme', plan: 'organization:org_1' },
    { props: { modePriority: 'user' }, seed: signedIn(), name: 'Acme', plan: 'organization:org_1' },
    {
      props: {},
      seed: signedIn({ client: fapiClient([personalSession]) }),
      name: 'Personal account',
      plan: 'user:user_1',
    },
  ] as const)('badges the active row, $name, with its plan in the popup', async ({ props, seed, name, plan }) => {
    await renderSwitcher(
      { ...props, triggerBadge: ({ kind, id }) => Promise.resolve({ id: 'pro', label: `${kind}:${id}` }) },
      seed,
    );
    await open();

    const row = () => requiredPopup().querySelector('[aria-current="true"]');
    await waitFor(() => expect(row()?.querySelector('.cl-badge')).toHaveTextContent(plan));
    expect(row()?.querySelector('.cl-badge')).toHaveAttribute('data-badge-id', 'pro');
    expect(row()?.querySelector('[class*="-item-label"]')).toHaveTextContent(new RegExp(`^${name}$`));
    expect(requiredPopup().querySelectorAll('.cl-badge')).toHaveLength(1);
  });

  it('badges no row while the plan is pending or for null', async () => {
    const badge = deferred<{ id: string; label: string } | null>();
    await renderSwitcher({ triggerBadge: () => badge.promise });
    await open();

    expect(requiredPopup().querySelector('.cl-badge')).toBeNull();
    await act(() => badge.resolve(null));
    expect(requiredPopup().querySelector('.cl-badge')).toBeNull();
  });

  it('keeps the plan on the active row when the trigger label is hidden', async () => {
    const triggerBadge = vi.fn(() => Promise.resolve({ id: 'pro', label: 'Pro plan' }));
    await renderSwitcher({ showTriggerLabel: false, triggerBadge });

    expect(trigger()).toHaveAccessibleName('Open account menu for Alice Smith');
    await waitFor(() => expect(triggerBadge).toHaveBeenCalledWith({ kind: 'organization', id: 'org_1' }));
    expect(trigger()).not.toHaveTextContent('Acme');
    expect(trigger()).not.toHaveTextContent('Pro plan');

    await open();
    await waitFor(() =>
      expect(requiredPopup().querySelector('[aria-current="true"] .cl-badge')).toHaveTextContent('Pro plan'),
    );
  });
});
