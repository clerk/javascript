import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { page } from 'vitest/browser';

import { serveFapi } from '../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEmailAddress,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../__tests__/feature/fapi';
import { renderWithClerk } from '../../__tests__/feature/render';
import { captureTelemetry, debugTelemetry } from '../../__tests__/feature/telemetry';
import {
  APIKeys,
  CreateOrganization,
  GoogleOneTap,
  InviteMembersButton,
  OAuthConsent,
  OAuthDeviceVerification,
  OrganizationList,
  OrganizationProfile,
  OrganizationSwitcher,
  Profile,
  SignInButton,
  SignInWithMetamaskButton,
  SignOutButton,
  SignUpButton,
  Switcher,
  TaskChooseOrganization,
  TaskResetPassword,
  TaskSetupMFA,
  UserAvatar,
  UserButton,
  UserProfile,
  Waitlist,
} from '../../ui';
import * as ui from '../../ui';
import OrganizationProfileModalContent from '../organization-profile/organization-profile.modal-content';
import type { MosaicProfile } from '../profile-pages/use-mosaic-profile';

beforeAll(async () => {
  await import('../profile/profile.modal-content');
  await import('../user-profile/user-profile.modal-content');
  await import('../organization-profile/organization-profile.modal-content');
});

const acme = fapiOrganization({ id: 'org_1', name: 'Acme' });

const signedIn = {
  client: fapiClient([
    fapiSession({
      id: 'sess_1',
      user: fapiUser({
        id: 'user_1',
        first_name: 'Alice',
        email_addresses: [fapiEmailAddress({ id: 'idn_alice', email_address: 'alice@example.com' })],
        organization_memberships: [fapiMembership(acme)],
      }),
      last_active_organization_id: 'org_1',
    }),
  ]),
  memberships: [fapiMembership(acme)],
};

const noAppearance = { appearanceProp: false, theme: false, elements: false, variables: false };

const opened = (component: string) => ({ component, source: 'mosaic', ...noAppearance });

async function openSettings(ui: ReactElement, profile: MosaicProfile) {
  await page.viewport(1280, 800);
  onTestFinished(() => page.viewport(414, 896));
  serveFapi(signedIn);
  await renderWithClerk(ui, debugTelemetry, undefined, { newProfiles: true }, profile);
  const user = userEvent.setup();
  await clickSettings(user);
  return user;
}

async function clickSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /Open (account|organization) menu/ }));
  const popup = await screen.findByRole('dialog', { name: /^(Account|Organizations)$/ });
  await user.click(await within(popup).findByRole('button', { name: 'Settings' }));
  await screen.findAllByRole('tab');
}

const switcherDefaults = {
  showTriggerLabel: true,
  triggerBadge: 'default',
  customMenuItems: 0,
  menuItemOrder: false,
};

const organizationDefaults = {
  hidePersonal: false,
  skipInvitationScreen: false,
  createOrganizationMode: 'modal',
};

const profileDefaults = {
  routing: 'virtual',
  customPageCount: 0,
  pageOrder: false,
  hideAPIKeys: false,
};

const terms = { label: 'Terms', path: 'terms', content: <p>Terms</p> };

const cases: { ui: ReactElement; payload: Record<string, unknown> }[] = [
  { ui: <APIKeys showDescription />, payload: { component: 'APIKeys', showDescription: true } },
  {
    ui: <CreateOrganization skipInvitationScreen />,
    payload: { component: 'CreateOrganization', skipInvitationScreen: true },
  },
  {
    ui: <InviteMembersButton />,
    payload: { component: 'InviteMembersButton' },
  },
  { ui: <OAuthConsent />, payload: { component: 'OAuthConsent' } },
  {
    ui: <OrganizationList hidePersonal />,
    payload: { component: 'OrganizationList', hidePersonal: true, skipInvitationScreen: false },
  },
  {
    ui: <Profile mode='user' />,
    payload: { component: 'Profile', mode: 'user', ...profileDefaults },
  },
  {
    ui: <Profile />,
    payload: { component: 'Profile', mode: 'default', ...profileDefaults },
  },
  {
    ui: (
      <UserProfile
        routing='hash'
        customPages={[{ path: 'usage', label: 'Usage', icon: <span />, content: <p /> }]}
        pageOrder={['account', 'usage']}
        apiKeysProps={{ hide: true }}
      />
    ),
    payload: {
      component: 'UserProfile',
      customPages: true,
      routing: 'hash',
      customPageCount: 1,
      pageOrder: true,
      hideAPIKeys: true,
    },
  },
  {
    ui: <OrganizationProfile />,
    payload: { component: 'OrganizationProfile', ...profileDefaults },
  },
  {
    ui: (
      <SignInButton
        mode='modal'
        withSignUp
      />
    ),
    payload: { component: 'SignInButton', mode: 'modal', withSignUp: true },
  },
  {
    ui: <SignInButton withSignUp={false} />,
    payload: { component: 'SignInButton', mode: 'redirect', withSignUp: false },
  },
  {
    ui: <SignUpButton />,
    payload: { component: 'SignUpButton', mode: 'redirect' },
  },
  { ui: <SignInWithMetamaskButton />, payload: { component: 'SignInWithMetamaskButton' } },
  {
    ui: <SignOutButton sessionId='sess_1' />,
    payload: { component: 'SignOutButton', singleSession: true },
  },
  {
    ui: <Switcher triggerVariant='condensed' />,
    payload: {
      component: 'Switcher',
      mode: 'combined',
      triggerVariant: 'condensed',
      ...switcherDefaults,
      ...organizationDefaults,
    },
  },
  {
    ui: (
      <UserButton
        showTriggerLabel={false}
        triggerBadge={() => Promise.resolve(null)}
        customMenuItems={[{ id: 'docs', label: 'Docs', href: '/docs' }]}
        menuItemOrder={['docs', 'settings']}
      />
    ),
    payload: {
      component: 'UserButton',
      showTriggerLabel: false,
      customItems: true,
      triggerBadge: 'custom',
      customMenuItems: 1,
      menuItemOrder: true,
    },
  },
  {
    ui: (
      <OrganizationSwitcher
        hidePersonal
        triggerBadge={false}
        createOrganizationUrl='/orgs/new'
      />
    ),
    payload: {
      component: 'OrganizationSwitcher',
      ...switcherDefaults,
      triggerBadge: 'off',
      hidePersonal: true,
      skipInvitationScreen: false,
      createOrganizationMode: 'navigation',
    },
  },
  {
    ui: <TaskChooseOrganization redirectUrlComplete='/dashboard' />,
    payload: { component: 'TaskChooseOrganization' },
  },
  { ui: <TaskResetPassword />, payload: { component: 'TaskResetPassword' } },
  { ui: <TaskSetupMFA redirectUrlComplete='/dashboard' />, payload: { component: 'TaskSetupMFA' } },
  { ui: <OAuthDeviceVerification />, payload: { component: 'OAuthDeviceVerification' } },
  { ui: <UserAvatar />, payload: { component: 'UserAvatar' } },
  { ui: <Waitlist />, payload: { component: 'Waitlist' } },
];

const openCases: { ui: ReactElement; payload: Record<string, unknown> }[] = [
  {
    ui: <GoogleOneTap cancelOnTapOutside={false} />,
    payload: { component: 'GoogleOneTap', cancelOnTapOutside: false },
  },
];

describe('Component mount telemetry', () => {
  it('covers every component the ui entry exports', () => {
    const providers = ['PortalProvider', 'UIProvider'];
    const exported = Object.keys(ui).filter(name => !providers.includes(name));

    expect(new Set([...cases, ...openCases].map(({ payload }) => payload.component))).toEqual(new Set(exported));
  });

  it.each(openCases)(
    'records one $payload.component open, as Clerk does, with its configuration',
    async ({ ui, payload }) => {
      const telemetry = captureTelemetry();
      serveFapi();

      await renderWithClerk(ui, debugTelemetry);

      expect(telemetry.opens()).toEqual([{ ...payload, source: 'mosaic', ...noAppearance }]);
      expect(telemetry.mounts()).toEqual([]);
    },
  );

  it.each(cases)('records one $payload.component mount with its configuration', async ({ ui, payload }) => {
    const telemetry = captureTelemetry();
    serveFapi();

    await renderWithClerk(ui, debugTelemetry);

    expect(telemetry.mounts()).toEqual([{ ...payload, source: 'mosaic', ...noAppearance }]);
  });

  it('does not record again when the props change', async () => {
    const telemetry = captureTelemetry();
    serveFapi();

    const view = await renderWithClerk(<SignInButton />, debugTelemetry);
    view.rerender(<SignInButton mode='modal' />);

    expect(telemetry.mounts()).toEqual([
      { component: 'SignInButton', source: 'mosaic', ...noAppearance, mode: 'redirect' },
    ]);
  });

  it('records nothing when Clerk opens the organization profile modal', async () => {
    const telemetry = captureTelemetry();
    serveFapi();

    await renderWithClerk(
      <OrganizationProfileModalContent
        options={undefined}
        close={vi.fn()}
        path='/organization'
        routing='virtual'
      />,
      debugTelemetry,
    );

    expect(telemetry.mounts()).toEqual([]);
  });

  it("records through the app's collector, so the app's telemetry options apply", async () => {
    captureTelemetry();
    serveFapi();
    const view = await renderWithClerk(<SignInButton />, debugTelemetry);
    const { telemetry } = view.clerk;
    if (!telemetry) {
      throw new Error('expected Clerk to create a telemetry collector');
    }
    const record = vi.spyOn(telemetry, 'record');

    view.rerender(<SignUpButton />);

    expect(record.mock.calls.map(([event]) => event.payload.component)).toEqual(['SignUpButton']);
  });

  it.each([
    {
      ui: <UserProfile />,
      profile: { userProfileProps: { routing: 'hash' as const, customPages: [terms], apiKeysProps: { hide: true } } },
      payload: {
        component: 'UserProfile',
        customPages: true,
        routing: 'hash',
        customPageCount: 1,
        pageOrder: false,
        hideAPIKeys: true,
      },
    },
    {
      ui: <Profile mode='user' />,
      profile: { userProfileProps: { routing: 'hash' as const, customPages: [terms] } },
      payload: {
        component: 'Profile',
        mode: 'user',
        ...profileDefaults,
        customPages: true,
        routing: 'hash',
        customPageCount: 1,
      },
    },
    {
      ui: <OrganizationProfile />,
      profile: { organizationProfileProps: { routing: 'hash' as const, customPages: [terms], pageOrder: ['terms'] } },
      payload: {
        component: 'OrganizationProfile',
        ...profileDefaults,
        customPages: true,
        routing: 'hash',
        customPageCount: 1,
        pageOrder: true,
      },
    },
  ])('records the $payload.component configuration the provider fills in', async ({ ui, profile, payload }) => {
    const telemetry = captureTelemetry();
    serveFapi();

    await renderWithClerk(ui, debugTelemetry, undefined, undefined, profile);

    expect(telemetry.mounts()).toEqual([{ ...payload, source: 'mosaic', ...noAppearance }]);
  });

  it.each([
    {
      name: 'its own organization pages',
      ui: <Profile organizationProfileProps={{ customPages: [terms] }} />,
      profile: {},
      expected: { customPages: true },
    },
    {
      name: 'the provider organization pages',
      ui: <Profile />,
      profile: { organizationProfileProps: { customPages: [terms] } },
      expected: { customPages: true },
    },
    {
      name: 'no organization pages in user mode',
      ui: <Profile />,
      profile: { combined: false, organizationProfileProps: { customPages: [terms] } },
      expected: {},
    },
  ])('marks custom pages on a combined Profile mount from $name', async ({ ui, profile, expected }) => {
    const telemetry = captureTelemetry();
    serveFapi();

    await renderWithClerk(ui, debugTelemetry, undefined, undefined, profile);

    expect(telemetry.mounts()).toEqual([
      { component: 'Profile', mode: 'default', ...profileDefaults, ...expected, source: 'mosaic', ...noAppearance },
    ]);
  });
});

describe('Profile modal telemetry', () => {
  it.each([
    { ui: <Switcher />, combined: true, component: 'Profile' },
    { ui: <UserButton />, combined: false, component: 'UserProfile' },
    { ui: <OrganizationSwitcher />, combined: false, component: 'OrganizationProfile' },
  ])('records one $component open when Settings opens it', async ({ ui, combined, component }) => {
    const telemetry = captureTelemetry();

    await openSettings(ui, { combined });

    expect(telemetry.opens()).toEqual([opened(component)]);
  });

  it('marks organization custom pages on a combined Profile open', async () => {
    const telemetry = captureTelemetry();

    await openSettings(<Switcher />, { combined: true, organizationProfileProps: { customPages: [terms] } });

    expect(telemetry.opens()).toEqual([{ ...opened('Profile'), customPages: true }]);
  });

  it.each([
    { ui: <Switcher />, combined: true, component: 'Profile', expected: { customPages: true } },
    { ui: <UserButton />, combined: false, component: 'UserProfile', expected: { customPages: true } },
    {
      ui: <OrganizationSwitcher />,
      combined: false,
      component: 'OrganizationProfile',
      expected: { customPages: true },
    },
  ])(
    'marks custom pages on a $component open as the Clerk modal does',
    async ({ ui, combined, component, expected }) => {
      const telemetry = captureTelemetry();

      await openSettings(ui, {
        combined,
        userProfileProps: { customPages: [terms] },
        organizationProfileProps: { customPages: [terms] },
      });

      expect(telemetry.opens()).toEqual([{ ...opened(component), ...expected }]);
    },
  );

  it('records each time the modal opens again', async () => {
    const telemetry = captureTelemetry();
    const user = await openSettings(<UserButton />, { combined: false });

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryAllByRole('tab')).toEqual([]));
    await clickSettings(user);

    expect(telemetry.opens()).toEqual([opened('UserProfile'), opened('UserProfile')]);
  });
});
