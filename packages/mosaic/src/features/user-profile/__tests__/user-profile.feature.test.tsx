import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';

import { openDialog } from '../../../__tests__/feature/dialog';
import { holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnterpriseAccount,
  fapiEnvironment,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { openMenu } from '../../../__tests__/feature/menu';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { useModal } from '../../../modals/use-modal';
import { useVirtualEntries } from '../../../routing/owner-registry';
import { UserProfile } from '../user-profile';
import { userProfileModal } from '../user-profile.modal';
import { signedIn } from '../user-profile-connected-accounts-section/__tests__/user-profile-connected-accounts.fixtures';

function serve({ userAPIKeysEnabled = false } = {}) {
  return serveFapi({
    environment: fapiEnvironment({ api_keys_settings: { user_api_keys_enabled: userAPIKeysEnabled } }),
    client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) })]),
  });
}

beforeAll(() => page.viewport(1280, 800));

function tabNames() {
  return screen.getAllByRole('tab').map(tab => tab.textContent);
}

function Entry({ base }: { base: string }) {
  return <output data-testid='entry'>{JSON.stringify(useVirtualEntries().get(base) ?? null)}</output>;
}

const entry = () => JSON.parse(screen.getByTestId('entry').textContent ?? 'null');

function OpenProfile({ page }: { page?: string }) {
  const profile = useModal(userProfileModal);
  return (
    <>
      <button onClick={() => profile.open(page === undefined ? undefined : { page })}>Open profile</button>
      <button onClick={() => profile.close()}>Close profile</button>
    </>
  );
}

describe('UserProfile', () => {
  it('shows the fallback while Clerk loads, then the account page', async () => {
    serve();
    const environment = holdRequests('get', '/v1/environment');
    const rendering = renderWithClerk(<UserProfile fallback={<p>Loading profile</p>} />);
    expect(await screen.findByText('Loading profile')).toBeVisible();
    environment.release();
    await rendering;
    expect(screen.queryByText('Loading profile')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Account' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toBeVisible();
  });

  it('renders nothing when signed out', async () => {
    const fapi = serve();
    fapi.client = fapiClient();
    await renderWithClerk(<UserProfile fallback={<p>Loading profile</p>} />);
    expect(screen.queryByRole('navigation', { name: 'User profile' })).toBeNull();
    expect(screen.queryByText('Loading profile')).toBeNull();
  });

  it.each([
    { userAPIKeysEnabled: false, tabs: ['Account', 'Security'] },
    { userAPIKeysEnabled: true, tabs: ['Account', 'Security', 'API Keys'] },
  ])(
    'lists API keys only when user API keys are enabled: $userAPIKeysEnabled',
    async ({ userAPIKeysEnabled, tabs }) => {
      serve({ userAPIKeysEnabled });
      await renderWithClerk(<UserProfile />);
      expect(tabNames()).toEqual(tabs);
    },
  );

  it.each([
    { hide: true, tabs: ['Account', 'Security'] },
    { hide: false, tabs: ['Account', 'Security', 'API Keys'] },
  ])('lists API keys only when they are not hidden: $hide', async ({ hide, tabs }) => {
    serve({ userAPIKeysEnabled: true });
    await renderWithClerk(<UserProfile apiKeysProps={{ hide }} />);
    expect(tabNames()).toEqual(tabs);
  });

  it('passes the API keys options to the API keys page', async () => {
    serve({ userAPIKeysEnabled: true });
    await renderWithClerk(<UserProfile apiKeysProps={{ showDescription: true }} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('tab', { name: 'API Keys' }));
    await screen.findByText('API keys loaded');
    const dialog = await openDialog(user, screen.getByRole('button', { name: 'Create API key' }), {
      name: 'Add new API key',
    });
    expect(within(dialog).getByRole('textbox', { name: 'Description' })).toBeVisible();
  });

  it('switches pages from the navigation', async () => {
    serve({ userAPIKeysEnabled: true });
    await renderWithClerk(<UserProfile />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('tab', { name: 'Security' }));
    expect(screen.getByRole('tab', { name: 'Security' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 3, name: 'Security' })).toBeVisible();

    await user.click(screen.getByRole('tab', { name: 'API Keys' }));
    expect(screen.getByRole('heading', { level: 3, name: 'API Keys' })).toBeVisible();
  });

  it('finds a search target on a page of your own, and brings it into view', async () => {
    serve();
    const user = userEvent.setup();
    await renderWithClerk(
      <UserProfile
        showSearch
        customPages={[
          {
            path: 'usage',
            label: 'Usage',
            search: [{ id: 'quota', label: 'Quota' }],
            content: (
              <UserProfile.SearchTarget
                id='quota'
                render={<section />}
              >
                <h3>Quota</h3>
              </UserProfile.SearchTarget>
            ),
          },
        ]}
      />,
    );

    await user.type(screen.getByRole('combobox', { name: 'Search' }), 'quota');
    expect(screen.getByRole('tablist', { hidden: true }).checkVisibility()).toBe(false);
    await user.click(screen.getByRole('option', { name: 'Quota' }));

    const quota = screen.getByRole('heading', { name: 'Quota' });
    expect(quota).toBeVisible();
    expect(quota.parentElement).toHaveFocus();
  });

  it('draws the highlight around a found target without positioning the target', async () => {
    const slowHighlight = document.createElement('style');
    slowHighlight.textContent = '.cl-profile-search-highlight { animation-duration: 60s !important; }';
    document.head.append(slowHighlight);
    onTestFinished(() => slowHighlight.remove());
    serve();
    const user = userEvent.setup();
    await renderWithClerk(
      <UserProfile
        showSearch
        customPages={[
          {
            path: 'usage',
            label: 'Usage',
            search: [{ id: 'quota', label: 'Quota' }],
            content: (
              <UserProfile.SearchTarget
                id='quota'
                render={<section />}
              >
                <h3>Quota</h3>
              </UserProfile.SearchTarget>
            ),
          },
        ]}
      />,
    );

    await user.type(screen.getByRole('combobox', { name: 'Search' }), 'quota');
    await user.click(screen.getByRole('option', { name: 'Quota' }));

    const target = screen.getByRole('heading', { name: 'Quota' }).closest('section');
    const highlight = document.querySelector('.cl-profile-search-highlight');
    if (!target || !highlight) {
      throw new Error('Expected a highlighted target');
    }
    expect(getComputedStyle(target).position).toBe('static');
    const around = target.getBoundingClientRect();
    const drawn = highlight.getBoundingClientRect();
    expect(drawn.left).toBeCloseTo(around.left - 12);
    expect(drawn.top).toBeCloseTo(around.top - 12);
    expect(drawn.width).toBeCloseTo(around.width + 24);
    expect(drawn.height).toBeCloseTo(around.height + 24);
  });

  it.each([
    { showSearch: undefined, shown: false },
    { showSearch: true, shown: true },
  ])('shows the search only when asked: $showSearch', async ({ showSearch, shown }) => {
    serve();
    await renderWithClerk(<UserProfile showSearch={showSearch} />);
    expect(screen.queryByRole('combobox', { name: 'Search' }) !== null).toBe(shown);
  });

  it.each([
    { passkey: false, results: [] },
    { passkey: true, results: ['Passkeys'] },
  ])('finds a section only when the instance shows it: passkeys $passkey', async ({ passkey, results }) => {
    serveFapi({
      environment: fapiEnvironment({ attributes: { passkey: { enabled: passkey } } }),
      client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) })]),
    });
    const user = userEvent.setup();
    await renderWithClerk(<UserProfile showSearch />);

    await user.type(screen.getByRole('combobox', { name: 'Search' }), 'passkey');

    expect(screen.queryAllByRole('option').map(option => option.textContent)).toEqual(results);
  });

  it.each([
    { disableAdditionalIdentifications: true, results: [] },
    { disableAdditionalIdentifications: false, results: ['Connected accounts'] },
  ])(
    'finds connected accounts only when the section shows: disableAdditionalIdentifications $disableAdditionalIdentifications',
    async ({ disableAdditionalIdentifications, results }) => {
      serveFapi({
        environment: fapiEnvironment({
          user_settings: {
            enterprise_sso: { enabled: true, self_serve_sso: false, self_serve_directory_sync: false },
            social: {
              oauth_google: {
                enabled: true,
                required: false,
                authenticatable: true,
                strategy: 'oauth_google',
                name: 'Google',
                logo_url: null,
              },
            },
          },
        }),
        client: fapiClient([
          fapiSession({
            id: 'sess_1',
            user: fapiUser({
              id: 'user_1',
              enterprise_accounts: [
                fapiEnterpriseAccount(
                  { id: 'eac_1' },
                  { disable_additional_identifications: disableAdditionalIdentifications },
                ),
              ],
            }),
          }),
        ]),
      });
      const user = userEvent.setup();
      await renderWithClerk(<UserProfile showSearch />);

      await user.type(screen.getByRole('combobox', { name: 'Search' }), 'connected');

      expect(screen.queryAllByRole('option').map(option => option.textContent)).toEqual(results);
    },
  );

  it('finds the sections of a closed page without loading it', async () => {
    serve();
    const sessions = holdRequests('get', '/v1/me/sessions/active');
    const user = userEvent.setup();
    await renderWithClerk(<UserProfile showSearch />);

    await user.type(screen.getByRole('combobox', { name: 'Search' }), 'devices');

    expect(within(screen.getByRole('group', { name: 'Security' })).getByRole('option')).toHaveTextContent(
      'Active devices',
    );
    expect(sessions.requests).toHaveLength(0);
    sessions.release();
  });

  it('brings a found section into view once its page has loaded it', async () => {
    serveFapi({
      environment: fapiEnvironment(),
      client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) })]),
      activeDevices: [],
      deviceTrackingEnabled: false,
    });
    const sessions = holdRequests('get', '/v1/me/sessions/active');
    const user = userEvent.setup();
    await renderWithClerk(<UserProfile showSearch />);

    await user.type(screen.getByRole('combobox', { name: 'Search' }), 'devices');
    await user.click(screen.getByRole('option', { name: 'Active devices' }));
    await waitFor(() => expect(sessions.requests).toHaveLength(1));
    sessions.release();

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Active devices' }).closest('.cl-profile-search-target'),
      ).toHaveFocus(),
    );
  });

  it('leaves focus where the user moved it while the found section loads', async () => {
    serveFapi({
      environment: fapiEnvironment(),
      client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) })]),
      activeDevices: [],
      deviceTrackingEnabled: false,
    });
    const sessions = holdRequests('get', '/v1/me/sessions/active');
    const user = userEvent.setup();
    await renderWithClerk(<UserProfile showSearch />);

    await user.type(screen.getByRole('combobox', { name: 'Search' }), 'devices');
    await user.click(screen.getByRole('option', { name: 'Active devices' }));
    await waitFor(() => expect(sessions.requests).toHaveLength(1));
    await user.click(screen.getByRole('combobox', { name: 'Search' }));
    sessions.release();

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Active devices' }).closest('.cl-profile-search-target'),
      ).not.toBeNull(),
    );
    expect(screen.getByRole('combobox', { name: 'Search' })).toHaveFocus();
  });

  it('finds a section by the name a localization gives it', async () => {
    serve();
    const user = userEvent.setup();
    await renderWithClerk(<UserProfile showSearch />, undefined, {
      overrides: { userProfile: { password: { label: 'Passphrase' } } },
    });

    await user.type(screen.getByRole('combobox', { name: 'Search' }), 'passphrase');
    await user.click(screen.getByRole('option', { name: 'Passphrase' }));

    expect(screen.getByRole('heading', { name: 'Passphrase' }).closest('.cl-profile-search-target')).toHaveFocus();
  });

  it('leaves the page where it is when the found target is already in view', async () => {
    serve();
    const user = userEvent.setup();
    await renderWithClerk(
      <div
        data-testid='scroller'
        style={{ height: 400, overflowY: 'auto' }}
      >
        <UserProfile showSearch />
      </div>,
    );
    const scroller = screen.getByTestId('scroller');

    await user.type(screen.getByRole('combobox', { name: 'Search' }), 'password');
    await user.click(screen.getByRole('option', { name: 'Password' }));
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);

    expect(screen.getByRole('heading', { level: 3, name: 'Security' })).toBeVisible();
    expect(scroller.scrollTop).toBe(0);
  });

  it('adds custom pages in the requested order and opens on the first', async () => {
    serve();
    await renderWithClerk(
      <UserProfile
        customPages={[{ path: 'usage', label: 'Usage', content: <p>Usage this month</p> }]}
        pageOrder={['usage', 'account']}
      />,
    );
    expect(tabNames()).toEqual(['Usage', 'Account', 'Security']);
    expect(screen.getByRole('tab', { name: 'Usage' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Usage this month')).toBeVisible();
  });

  it('keeps the root page at the base and writes the segments legacy used', async () => {
    serve({ userAPIKeysEnabled: true });
    await renderWithClerk(
      <>
        <UserProfile />
        <Entry base='/user' />
      </>,
    );
    const user = userEvent.setup();
    expect(entry()).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'API Keys' }));
    expect(entry()).toEqual(['api-keys']);

    await user.click(screen.getByRole('tab', { name: 'Account' }));
    expect(entry()).toEqual([]);
  });

  it('opens as a modal on the requested page, writing the segment legacy used', async () => {
    serve({ userAPIKeysEnabled: true });
    await renderWithClerk(
      <>
        <OpenProfile page='apiKeys' />
        <Entry base='/modal/user' />
      </>,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Open profile' }));
    const dialog = await screen.findByRole('dialog');

    expect(await within(dialog).findByRole('tab', { name: 'API Keys' })).toHaveAttribute('aria-selected', 'true');
    expect(entry()).toEqual(['api-keys']);
  });

  it('opens as a modal on the first page when the requested page is unavailable', async () => {
    serve({ userAPIKeysEnabled: false });
    await renderWithClerk(
      <>
        <OpenProfile page='apiKeys' />
        <Entry base='/modal/user' />
      </>,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Open profile' }));
    const dialog = await screen.findByRole('dialog');

    expect(await within(dialog).findByRole('tab', { name: 'Account' })).toHaveAttribute('aria-selected', 'true');
    expect(within(dialog).queryByRole('tab', { name: 'API Keys' })).not.toBeInTheDocument();
    await waitFor(() => expect(entry()).toEqual([]));
  });

  it('opens as a modal on the root page with an empty entry', async () => {
    serve();
    await renderWithClerk(
      <>
        <OpenProfile page='account' />
        <Entry base='/modal/user' />
      </>,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Open profile' }));
    const dialog = await screen.findByRole('dialog');

    expect(await within(dialog).findByRole('tab', { name: 'Account' })).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(entry()).toEqual([]));
  });

  it('clears the modal entry when a profile closes, so it reopens on the first page', async () => {
    serve();
    await renderWithClerk(
      <>
        <OpenProfile page='security' />
        <Entry base='/modal/user' />
      </>,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Open profile' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('tab', { name: 'Security' })).toHaveAttribute('aria-selected', 'true');

    await user.click(screen.getByRole('button', { name: 'Close profile' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(entry()).toBeNull();
  });

  it('starts on the first page again after it was unmounted', async () => {
    serve();
    const { rerender } = await renderWithClerk(<UserProfile key='first' />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('tab', { name: 'Security' }));
    rerender(<p>Elsewhere</p>);
    rerender(<UserProfile key='second' />);

    expect(screen.getByRole('tab', { name: 'Account' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toBeVisible();
  });

  it('falls back to the first page when the current page disappears', async () => {
    serve({ userAPIKeysEnabled: true });
    const { rerender } = await renderWithClerk(<UserProfile />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('tab', { name: 'API Keys' }));
    expect(screen.getByRole('tab', { name: 'API Keys' })).toHaveAttribute('aria-selected', 'true');

    rerender(<UserProfile apiKeysProps={{ hide: true }} />);

    await waitFor(() => expect(screen.getByRole('tab', { name: 'Account' })).toHaveAttribute('aria-selected', 'true'));
    expect(tabNames()).toEqual(['Account', 'Security']);
  });

  it('routes two profiles on one page independently when they have different bases', async () => {
    serve();
    await renderWithClerk(
      <>
        <UserProfile path='/first' />
        <UserProfile path='/second' />
      </>,
    );
    const user = userEvent.setup();
    const [first, second] = screen.getAllByRole('navigation', { name: 'User profile' }).map(nav => within(nav));

    await user.click(first.getByRole('tab', { name: 'Security' }));

    expect(first.getByRole('tab', { name: 'Security' })).toHaveAttribute('aria-selected', 'true');
    expect(second.getByRole('tab', { name: 'Account' })).toHaveAttribute('aria-selected', 'true');
  });

  it("adds the provider's account pages", async () => {
    serve();
    await renderWithClerk(<UserProfile />, undefined, undefined, undefined, {
      userProfileProps: { customPages: [{ path: 'usage', label: 'Usage', content: <p>Usage</p> }] },
      organizationProfileProps: { customPages: [{ path: 'audit', label: 'Audit log', content: <p>Audit</p> }] },
    });
    expect(tabNames()).toEqual(['Account', 'Security', 'Usage']);
  });

  it('passes additional OAuth scopes to connected accounts', async () => {
    serveFapi(signedIn());
    await renderWithClerk(<UserProfile additionalOAuthScopes={{ google: ['calendar'] }} />);
    const user = userEvent.setup();

    await openMenu(user, screen.getByRole('button', { name: 'Manage Google' }));
    expect(screen.getByRole('menuitem', { name: 'Reconnect' })).toBeEnabled();
  });
});

describe('UserProfile with an active organization', () => {
  it('lists only the account pages', async () => {
    const acme = fapiOrganization({ id: 'org_1', name: 'Acme' });
    const memberships = [fapiMembership(acme)];
    const user = fapiUser({ id: 'user_1', organization_memberships: memberships });
    serveFapi({
      environment: fapiEnvironment(),
      client: fapiClient([fapiSession({ id: 'sess_1', user, last_active_organization_id: acme.id })]),
      memberships,
    });
    await renderWithClerk(<UserProfile />);
    expect(tabNames()).toEqual(['Account', 'Security']);
  });
});

describe('UserProfile routed in the URL', () => {
  function startAt(url: string) {
    const original = window.location.href;
    window.history.replaceState(null, '', url);
    onTestFinished(() => window.history.replaceState(null, '', original));
  }

  function expectSelected(name: string) {
    expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
  }

  it('opens on the page in the pathname and writes each page change there', async () => {
    serve();
    startAt('/profile/security?keep=1');
    await renderWithClerk(
      <UserProfile
        routing='path'
        path='/profile'
      />,
    );
    const user = userEvent.setup();
    expectSelected('Security');

    await user.click(screen.getByRole('tab', { name: 'Account' }));
    expectSelected('Account');
    expect(window.location.pathname).toBe('/profile');
    expect(window.location.search).toBe('?keep=1');

    await user.click(screen.getByRole('tab', { name: 'Security' }));
    expectSelected('Security');
    expect(window.location.pathname).toBe('/profile/security');

    act(() => window.history.back());
    await waitFor(() => expectSelected('Account'));
    expect(window.location.pathname).toBe('/profile');
  });

  it('opens on the page in its query param and writes each page change there', async () => {
    serve();
    startAt('/app?keep=1&.user=security');
    await renderWithClerk(<UserProfile routing='query' />);
    const user = userEvent.setup();
    expectSelected('Security');

    await user.click(screen.getByRole('tab', { name: 'Account' }));
    expectSelected('Account');
    expect(window.location.pathname).toBe('/app');
    expect(window.location.search).toBe('?keep=1&.user=');

    await user.click(screen.getByRole('tab', { name: 'Security' }));
    expectSelected('Security');
    expect(window.location.search).toBe('?keep=1&.user=security');
  });

  it('replaces a page it does not have with its first page', async () => {
    serve();
    startAt('/app?.user=nowhere');
    await renderWithClerk(<UserProfile routing='query' />);
    expectSelected('Account');
    await waitFor(() => expect(window.location.search).toBe('?.user='));
  });

  it('starts over from the URL when its mode changes', async () => {
    serve();
    startAt('/app#.user=security');
    const { rerender } = await renderWithClerk(<UserProfile />);
    const user = userEvent.setup();
    expectSelected('Account');

    await user.click(screen.getByRole('tab', { name: 'Security' }));
    rerender(<UserProfile routing='query' />);
    expectSelected('Account');

    rerender(<UserProfile routing='hash' />);
    expectSelected('Security');
  });

  it('takes the mode from MosaicProvider', async () => {
    serve();
    startAt('/app?.account=security');
    await renderWithClerk(<UserProfile />, undefined, undefined, undefined, {
      userProfileProps: { routing: 'query', path: '/account' },
    });
    expectSelected('Security');
  });
});
