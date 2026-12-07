import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { type FakeFapiSeed, holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnvironment,
  fapiInvitation,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiSuggestion,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { click, query, type } from '../../../__tests__/testing';
import type { OrganizationListProps } from '../organization-list';
import { OrganizationList } from '../organization-list';

const acme = fapiOrganization({ id: 'org_1', name: 'Acme', slug: 'acme' });
const other = fapiOrganization({ id: 'org_2', name: 'Other', slug: 'other' });
const gamma = fapiOrganization({ id: 'org_3', name: 'Gamma', slug: 'gamma' });
const beta = fapiOrganization({ id: 'org_4', name: 'Beta', slug: 'beta' });

function signedIn({
  createOrganizationEnabled = true,
  ...overrides
}: FakeFapiSeed & { createOrganizationEnabled?: boolean } = {}): FakeFapiSeed {
  const alice = fapiUser({ id: 'user_1', first_name: 'Alice', create_organization_enabled: createOrganizationEnabled });
  return {
    environment: fapiEnvironment({ display_config: { after_create_organization_url: '/dashboard' } }),
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: 'org_1' })]),
    memberships: [fapiMembership(acme), fapiMembership(other)],
    invitations: [fapiInvitation('inv_1', gamma)],
    suggestions: [fapiSuggestion('sug_1', beta)],
    ...overrides,
  };
}

async function renderOrganizationList(seed: FakeFapiSeed = signedIn(), props: OrganizationListProps = {}) {
  const fapi = serveFapi(seed);
  const view = await renderWithClerk(<OrganizationList {...props} />);
  await waitFor(() => expect(query.text.maybe('Loading organizations…')).toBeNull());
  return { ...view, fapi };
}

const activeOrganizationId = (fapi: ReturnType<typeof serveFapi>) =>
  fapi.client.sessions.find(session => session.id === 'sess_1')?.last_active_organization_id ?? null;

async function enabledButton(name: string) {
  const button = await screen.findByRole('button', { name });
  await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'));
  return button;
}

describe('OrganizationList', () => {
  describe('availability', () => {
    it('renders nothing when nobody is signed in', async () => {
      serveFapi(signedIn({ client: fapiClient() }));
      const { container } = await renderWithClerk(<OrganizationList />);

      await waitFor(() => expect(container).toBeEmptyDOMElement());
    });

    it('renders the fallback until Clerk loads', async () => {
      serveFapi(signedIn());
      const view = renderWithClerk(<OrganizationList fallback={<p>Loading…</p>} />);

      expect(await query.text.wait('Loading…')).toBeVisible();
      await view;
      expect(await query.heading.wait('Choose an account')).toBeVisible();
      expect(query.text.maybe('Loading…')).toBeNull();
    });

    it('holds the rows in place until the first page of every list lands', async () => {
      serveFapi(signedIn());
      const memberships = holdRequests('get', '/v1/me/organization_memberships');
      await renderWithClerk(<OrganizationList />);

      await waitFor(() => expect(memberships.requests).toHaveLength(1));
      expect(query.status()).toHaveTextContent('Loading organizations…');
      expect(query.button.maybe('Acme')).toBeNull();

      memberships.release();
      expect(await query.button.wait('Acme')).toBeVisible();
    });
  });

  describe('listing', () => {
    it('lists the personal account, memberships, invitations and suggestions', async () => {
      await renderOrganizationList();

      expect(query.heading('Choose an account')).toBeVisible();
      expect(query.text('to continue to Acme')).toBeVisible();
      expect(query.button('Personal account')).toBeVisible();
      expect(query.button('Acme')).toBeVisible();
      expect(query.button('Other')).toBeVisible();
      expect(query.button('Join')).toHaveAccessibleDescription('Gamma');
      expect(query.button('Request to join')).toHaveAccessibleDescription('Beta');
    });

    it('leaves the personal account out with hidePersonal', async () => {
      await renderOrganizationList(signedIn(), { hidePersonal: true });

      expect(query.heading('Choose an organization')).toBeVisible();
      expect(query.button('Acme')).toBeVisible();
      expect(query.button.maybe('Personal account')).toBeNull();
    });

    it('leaves the personal account out when the instance forces an organization', async () => {
      const seed = signedIn();
      seed.environment = fapiEnvironment({ organization_settings: { force_organization_selection: true } });
      await renderOrganizationList(seed);

      expect(query.heading('Choose an organization')).toBeVisible();
      expect(query.button.maybe('Personal account')).toBeNull();
    });
  });

  describe('selecting an account', () => {
    it('makes the organization active and goes to afterSelectOrganizationUrl', async () => {
      const { fapi, navigate } = await renderOrganizationList(signedIn(), {
        afterSelectOrganizationUrl: '/orgs/:slug',
      });

      await click(query.button('Other'));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/orgs/other'));
      expect(activeOrganizationId(fapi)).toBe('org_2');
    });

    it('leaves the active organization for the personal account and goes to afterSelectPersonalUrl', async () => {
      const { fapi, navigate } = await renderOrganizationList(signedIn(), { afterSelectPersonalUrl: '/users/:id' });

      await click(query.button('Personal account'));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/users/user_1'));
      expect(activeOrganizationId(fapi)).toBeNull();
    });

    it('explains an organization the user can no longer reach, and offers to create one', async () => {
      await renderOrganizationList();
      const touch = holdRequests('post', '/v1/client/sessions/:id/touch');

      await click(query.button('Other'));
      await waitFor(() => expect(touch.requests).toHaveLength(1));
      touch.fail('organization_not_found_or_unauthorized');

      await waitFor(() =>
        expect(query.alert()).toHaveTextContent(
          'You are no longer a member of this organization. Please choose or create another one.',
        ),
      );
    });

    it('explains an organization the user can no longer reach, without offering to create one', async () => {
      await renderOrganizationList(signedIn({ createOrganizationEnabled: false }));
      const touch = holdRequests('post', '/v1/client/sessions/:id/touch');

      await click(query.button('Other'));
      await waitFor(() => expect(touch.requests).toHaveLength(1));
      touch.fail('organization_not_found_or_unauthorized');

      await waitFor(() =>
        expect(query.alert()).toHaveTextContent(
          'You are no longer a member of this organization. Please choose another one.',
        ),
      );
    });
  });

  describe('joining an organization', () => {
    it('accepts an invitation in place, after which the organization can be selected', async () => {
      const { fapi, navigate } = await renderOrganizationList(signedIn(), {
        afterSelectOrganizationUrl: '/orgs/:slug',
      });

      await click(query.button('Join'));
      await click(await enabledButton('Gamma'));

      expect(fapi.invitations[0]?.status).toBe('accepted');
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/orgs/gamma'));
    });

    it('requests to join a suggested organization, then waits on approval', async () => {
      const { fapi } = await renderOrganizationList();

      await click(query.button('Request to join'));

      const pending = await query.button.wait('Pending approval');
      await waitFor(() => expect(pending).not.toHaveAttribute('aria-busy'));
      expect(pending).toHaveAttribute('aria-disabled', 'true');
      expect(pending).toHaveFocus();
      expect(query.button.maybe('Request to join')).toBeNull();
      expect(fapi.suggestions[0]?.status).toBe('accepted');

      await click(pending);
      expect(fapi.suggestions[0]?.status).toBe('accepted');
    });

    it('stands the other rows down while one action runs, and shows why it failed', async () => {
      await renderOrganizationList();
      const accept = holdRequests('post', '/v1/me/organization_invitations/:id/accept');

      await click(query.button('Join'));
      await waitFor(() => expect(accept.requests).toHaveLength(1));
      expect(query.button('Acme')).toHaveAttribute('aria-disabled', 'true');
      expect(query.button('Request to join')).toHaveAttribute('aria-disabled', 'true');

      accept.fail('organization_invitation_not_pending');

      await waitFor(() => expect(query.alert()).toHaveTextContent('This invitation is no longer pending.'));
      expect(await enabledButton('Acme')).toBeVisible();
    });
  });

  describe('creating an organization', () => {
    it('moves to the create form within the card, and back to the list on cancel', async () => {
      await renderOrganizationList();

      await click(query.button('Create organization'));
      expect(await query.heading.wait('Create organization')).toBeVisible();
      await waitFor(() => expect(query.textbox('Name')).toHaveFocus());

      await click(query.button('Cancel'));
      expect(await query.heading.wait('Choose an account')).toBeVisible();
      await waitFor(() => expect(query.button('Create organization')).toHaveFocus());
    });

    it('creates the organization, goes to afterCreateOrganizationUrl and lists it', async () => {
      const { fapi, navigate } = await renderOrganizationList(signedIn(), { skipInvitationScreen: true });

      await click(query.button('Create organization'));
      await type('Initech', await query.textbox.wait('Name'));
      await click(query.button('Create organization'));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(await query.button.wait('Initech')).toBeVisible();
      expect(activeOrganizationId(fapi)).toBe(fapi.memberships.at(-1)?.organization.id);
    });

    it('starts on the create form, with no way back, when there is nothing to list', async () => {
      await renderOrganizationList(signedIn({ memberships: [], invitations: [], suggestions: [] }), {
        hidePersonal: true,
      });

      expect(await query.heading.wait('Create organization')).toBeVisible();
      expect(query.button.maybe('Cancel')).toBeNull();
    });

    it('offers no create button when the user cannot create organizations', async () => {
      await renderOrganizationList(signedIn({ createOrganizationEnabled: false }));

      expect(query.button('Acme')).toBeVisible();
      expect(query.button.maybe('Create organization')).toBeNull();
    });
  });
});
