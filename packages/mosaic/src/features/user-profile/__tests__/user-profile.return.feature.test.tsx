import { act, configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';

import { holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnvironment,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { useModal } from '../../../modals/use-modal';
import { MosaicProvider } from '../../../mosaic-provider';
import type { MosaicProfile } from '../../profile-pages/use-mosaic-profile';
import { UserProfile } from '../user-profile';
import { userProfileModal } from '../user-profile.modal';
import { signedIn } from '../user-profile-connected-accounts-section/__tests__/user-profile-connected-accounts.fixtures';

beforeAll(async () => {
  await import('../user-profile.modal-content');
  await import('../../profile/profile.modal-content');
});

beforeAll(() => page.viewport(1280, 800));

function serve() {
  serveFapi({
    activeDevices: [],
    environment: fapiEnvironment(),
    client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1' }) })]),
  });
}

function visit(search: string) {
  const original = window.location.href;
  window.history.replaceState(null, '', `${window.location.pathname}${search}#accounts`);
  onTestFinished(() => window.history.replaceState(null, '', original));
}

function OpenProfile() {
  const profile = useModal(userProfileModal);
  return (
    <>
      <button onClick={() => profile.open()}>Open profile</button>
      <button onClick={() => profile.close()}>Close profile</button>
    </>
  );
}

function strictMode() {
  configure({ reactStrictMode: true });
  onTestFinished(() => configure({ reactStrictMode: false }));
}

describe('UserProfile return after a redirect', () => {
  it.each([
    { name: 'renders normally', strict: false },
    { name: 'renders in StrictMode', strict: true },
  ])('reopens the profile modal on the page it names and removes the param when it $name', async ({ strict }) => {
    if (strict) {
      strictMode();
    }
    serve();
    visit('?__clerk_link.modal.user=security&tab=connections');

    await renderWithClerk(<p>Page</p>);

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('tab', { name: 'Security' })).toHaveAttribute('aria-selected', 'true');
    expect(window.location.search).toBe('?tab=connections');
    expect(window.location.hash).toBe('#accounts');
  });

  it('reopens the combined profile modal on the page it names', async () => {
    serve();
    visit('?__clerk_link.modal.profile=security');

    await renderWithClerk(<p>Page</p>);

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('tab', { name: 'Security' })).toHaveAttribute('aria-selected', 'true');
    expect(window.location.search).toBe('');
  });

  it('shows an inline profile on the page it names', async () => {
    serve();
    visit('?__clerk_link.user=security');

    await renderWithClerk(<UserProfile />);

    const tab = await screen.findByRole('tab', { name: 'Security' });
    await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'));
    expect(window.location.search).toBe('');
  });

  it('sends a connection from an inline profile back to its account page', async () => {
    serveFapi(signedIn([]));
    visit('?tab=connections');
    await renderWithClerk(<UserProfile />);
    const request = holdRequests('post', '/v1/me/external_accounts');

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Connect GitHub' }));
    await waitFor(() => expect(request.requests).toHaveLength(1));
    const body = new URLSearchParams(await request.requests[0]?.text());
    const returned = new URL(body.get('redirect_url') || '');
    expect(returned.searchParams.get('l.user')).toBe('');
    expect(returned.searchParams.get('tab')).toBe('connections');
    expect(returned.hash).toBe('#accounts');
    request.fail();
  });

  describe('from an emailed verification link', () => {
    const fromLink = (status: string) => `?__clerk_mosaic_user_profile=verify&__clerk_status=${status}`;

    it.each([
      { status: 'verified', title: 'Successfully verified email', description: 'Return to previous tab to continue' },
      { status: 'expired', title: 'This verification link has expired', description: 'Return to the original tab' },
      { status: 'failed', title: 'This verification link is invalid', description: 'Return to the original tab' },
      { status: 'unknown', title: 'This verification link is invalid', description: 'Return to the original tab' },
      { status: 'toString', title: 'This verification link is invalid', description: 'Return to the original tab' },
      {
        status: 'client_mismatch',
        title: 'Verification link is invalid for this device',
        description: 'To verify this email address, open the link on the device and browser where you requested it',
      },
    ])('shows the $status outcome in place of the profile', async ({ status, title, description }) => {
      serve();
      visit(fromLink(status));

      await renderWithClerk(<UserProfile />);

      const heading = await screen.findByRole('heading', { name: title });
      expect(heading.parentElement).toHaveTextContent(description);
      expect(screen.getByText('You may close this tab')).toBeInTheDocument();
      expect(screen.queryByRole('tab')).toBeNull();
    });

    it('shows the outcome when the link is opened where nobody is signed in', async () => {
      serveFapi({ environment: fapiEnvironment(), client: fapiClient([]) });
      visit(fromLink('client_mismatch'));

      await renderWithClerk(<UserProfile />);

      expect(
        await screen.findByRole('heading', { name: 'Verification link is invalid for this device' }),
      ).toBeInTheDocument();
    });

    it('keeps the outcome open in the profile modal when nobody is signed in', async () => {
      serveFapi({ environment: fapiEnvironment(), client: fapiClient([]) });
      visit(`${fromLink('client_mismatch')}&__clerk_link.modal.user=account`);

      await renderWithClerk(<p>Page</p>);

      const dialog = await screen.findByRole('dialog');
      await act(() => Promise.resolve());
      expect(dialog).toBeInTheDocument();
      expect(
        within(dialog).getByRole('heading', { name: 'Verification link is invalid for this device' }),
      ).toBeInTheDocument();
    });

    it('takes the outcome out of the URL, so the profile opened again shows its pages', async () => {
      serve();
      visit(`${fromLink('verified')}&__clerk_link.modal.user=account`);

      await renderWithClerk(<OpenProfile />);

      const dialog = await screen.findByRole('dialog');
      expect(await within(dialog).findByRole('heading', { name: 'Successfully verified email' })).toBeInTheDocument();
      await waitFor(() => expect(window.location.search).toBe(''));
      expect(within(dialog).getByRole('heading', { name: 'Successfully verified email' })).toBeInTheDocument();

      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: 'Close profile' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await user.click(screen.getByRole('button', { name: 'Open profile' }));

      const reopened = await screen.findByRole('dialog');
      expect(await within(reopened).findByRole('tab', { name: 'Account' })).toHaveAttribute('aria-selected', 'true');
    });

    it('shows the profile pages on a statically rendered page whose router suspends on reading the query', async () => {
      serve();
      const never = new Promise<never>(() => undefined);
      const adapter = {
        useSearchParams: (): string => {
          // eslint-disable-next-line @typescript-eslint/only-throw-error -- Suspending is React's thrown-thenable protocol; `React.use()` needs React 19.
          throw never;
        },
      };

      await renderWithClerk(
        <MosaicProvider routing={{ adapter }}>
          <UserProfile
            routing='hash'
            path='/user'
          />
        </MosaicProvider>,
      );

      expect(await screen.findByRole('tab', { name: 'Account' })).toBeInTheDocument();
    });

    it('shows the outcome in the profile modal it was sent from', async () => {
      serve();
      visit(`${fromLink('verified')}&__clerk_link.modal.user=account`);

      await renderWithClerk(<p>Page</p>);

      const dialog = await screen.findByRole('dialog');
      expect(await within(dialog).findByRole('heading', { name: 'Successfully verified email' })).toBeInTheDocument();
    });
  });

  describe("with the provider's profile", () => {
    const memberships = [fapiMembership(fapiOrganization({ id: 'org_1', name: 'Acme' }))];

    function serveInOrganization() {
      serveFapi({
        environment: fapiEnvironment(),
        client: fapiClient([
          fapiSession({
            id: 'sess_1',
            user: fapiUser({ id: 'user_1', organization_memberships: memberships }),
            last_active_organization_id: 'org_1',
          }),
        ]),
        memberships: { user_1: memberships },
      });
    }

    async function tabsAfterReturning(profile: MosaicProfile) {
      serveInOrganization();
      visit('?__clerk_link.modal.user=account');

      await renderWithClerk(<p>Page</p>, undefined, undefined, undefined, profile);

      const dialog = await screen.findByRole('dialog');
      await within(dialog).findByRole('tab', { name: 'Account' });
      return within(dialog)
        .getAllByRole('tab')
        .map(tab => tab.textContent);
    }

    it('keeps the custom pages', async () => {
      const tabs = await tabsAfterReturning({
        userProfileProps: { customPages: [{ label: 'Terms', path: 'terms', content: <p>Terms body</p> }] },
      });

      expect(tabs).toContain('Terms');
    });
  });
});
