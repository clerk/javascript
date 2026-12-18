import { useSession } from '@clerk/shared/react';
import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { tick } from '../../../__tests__/async';
import { type FakeFapiSeed, holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEmailAddress,
  fapiEnvironment,
  fapiInvitation,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { click, dispatch, focus, press, query, type } from '../../../__tests__/testing';
import {
  TaskChooseOrganization,
  TaskChooseOrganizationContent,
  useTaskChooseOrganizationFlow,
} from '../task-choose-organization';

const acme = fapiOrganization({ id: 'org_1', name: 'Acme', slug: 'acme' });
const other = fapiOrganization({ id: 'org_2', name: 'Other', slug: 'other' });
const gamma = fapiOrganization({ id: 'org_3', name: 'Gamma', slug: 'gamma' });

const chooseOrganization = { key: 'choose-organization' } as const;

function pending({
  createOrganizationEnabled = true,
  tasks = [chooseOrganization],
  organizations = [acme, other],
  exclusive,
  ...overrides
}: FakeFapiSeed & {
  createOrganizationEnabled?: boolean;
  tasks?: Array<{ key: 'choose-organization' | 'reset-password' | 'setup-mfa' }>;
  organizations?: Array<typeof acme>;
  exclusive?: typeof acme;
} = {}): FakeFapiSeed {
  const memberships = exclusive
    ? [fapiMembership({ ...exclusive, exclusive_membership: true })]
    : organizations.map(organization => fapiMembership(organization));
  const alice = fapiUser({
    id: 'user_1',
    first_name: 'Alice',
    email_addresses: [fapiEmailAddress({ id: 'email_1', email_address: 'alice@example.com' })],
    create_organization_enabled: createOrganizationEnabled,
    organization_memberships: memberships,
  });
  return {
    environment: fapiEnvironment({ organization_settings: { force_organization_selection: true } }),
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice, status: 'pending', tasks })]),
    memberships,
    ...overrides,
  };
}

/** Waits until activating the organization has settled and the card has heard it. */
async function activationSettled(clerk: Awaited<ReturnType<typeof renderWithClerk>>['clerk']) {
  await waitFor(() => expect(clerk.session?.status).toBe('active'));
  await waitFor(() => expect(clerk.__internal_setActiveInProgress).toBeFalsy());
  await act(tick);
}

async function renderTask(
  seed: FakeFapiSeed = pending(),
  options?: Parameters<typeof renderWithClerk>[1],
  redirectUrlComplete = '/done',
) {
  const fapi = serveFapi(seed);
  const view = await renderWithClerk(<TaskChooseOrganization redirectUrlComplete={redirectUrlComplete} />, options);
  await waitFor(() => expect(query.text.maybe('Loading organizations…')).toBeNull());
  return { ...view, fapi };
}

function HostCard() {
  const { session } = useSession();
  const task = useTaskChooseOrganizationFlow({ redirectUrlComplete: '/done' });

  return session?.currentTask ? <TaskChooseOrganizationContent controller={task} /> : null;
}

const session = (fapi: ReturnType<typeof serveFapi>) => fapi.client.sessions.find(s => s.id === 'sess_1');

describe('TaskChooseOrganization', () => {
  describe('availability', () => {
    it('renders nothing when nobody is signed in', async () => {
      serveFapi(pending({ client: fapiClient() }));
      const { container } = await renderWithClerk(<TaskChooseOrganization redirectUrlComplete='/done' />);

      await waitFor(() => expect(container).toBeEmptyDOMElement());
    });

    it('sends the user on when the session has no organization to choose', async () => {
      const { navigate, container } = await renderTask(pending({ tasks: [] }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/done'));
      expect(container).toBeEmptyDOMElement();
    });
  });

  describe('choosing an organization', () => {
    it('makes the selected organization active and finishes the task', async () => {
      const { fapi, navigate } = await renderTask();

      expect(query.heading('Choose an organization')).toBeVisible();
      expect(query.text('Join an existing organization or create a new one')).toBeVisible();

      await click(query.button('Other'));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/done'));
      expect(session(fapi)?.last_active_organization_id).toBe('org_2');
      expect(session(fapi)?.status).toBe('active');
    });

    it('goes on to the next task when one remains', async () => {
      const { navigate } = await renderTask(pending({ tasks: [chooseOrganization, { key: 'setup-mfa' }] }));

      await click(query.button('Acme'));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/tasks/setup-mfa')));
      expect(navigate).not.toHaveBeenCalledWith('/done');
    });

    it('activates the session when the next page fails to open', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { clerk, navigate } = await renderTask();
      navigate.mockRejectedValueOnce(new Error('Navigation failed'));

      await click(screen.getByRole('button', { name: 'Other' }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/done'));
      await waitFor(() => expect(clerk.organization?.id).toBe('org_2'));
      expect(clerk.session?.status).toBe('active');
    });

    it('holds the list still and disables the other rows while selecting', async () => {
      await renderTask();
      const touch = holdRequests('post', '/v1/client/sessions/:id/touch');

      await click(query.button('Other'));
      await waitFor(() => expect(touch.requests).toHaveLength(1));

      expect(query.button(/Other/)).toHaveAttribute('aria-busy', 'true');
      expect(query.button('Acme')).toHaveAttribute('aria-disabled', 'true');
      touch.release();
    });

    it('keeps the list up, pending, after the selection settles, until the page changes', async () => {
      const { navigate, clerk } = await renderTask();

      await click(screen.getByRole('button', { name: 'Other' }));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/done'));
      await activationSettled(clerk);

      expect(screen.getByRole('button', { name: /Other/ })).toHaveAttribute('aria-busy', 'true');
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
      expect(navigate).toHaveBeenCalledTimes(1);
    });

    it('frees the card after the selection when it lands on this page', async () => {
      await renderTask(pending(), undefined, window.location.href);

      await click(screen.getByRole('button', { name: 'Other' }));

      await waitFor(() => expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull());
    });

    it('explains an organization the user can no longer reach', async () => {
      await renderTask(pending({ createOrganizationEnabled: false }));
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

    it('lists invitations to join', async () => {
      await renderTask(pending({ invitations: [fapiInvitation('inv_1', gamma)] }));

      expect(query.text('Gamma')).toBeVisible();
      expect(query.button('Join')).toBeVisible();
    });
  });

  describe('an exclusive member', () => {
    it('activates their organization without asking', async () => {
      const { fapi, navigate } = await renderTask(pending({ exclusive: acme }));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/done'));
      expect(session(fapi)?.last_active_organization_id).toBe('org_1');
    });

    it('falls back to the list when activating fails', async () => {
      serveFapi(pending({ exclusive: acme }));
      const touch = holdRequests('post', '/v1/client/sessions/:id/touch');
      const { navigate } = await renderWithClerk(<TaskChooseOrganization redirectUrlComplete='/done' />);

      await waitFor(() => expect(touch.requests).toHaveLength(1));
      touch.fail('organization_not_found_or_unauthorized');

      await waitFor(() =>
        expect(query.alert()).toHaveTextContent(
          'You are no longer a member of this organization. Please choose or create another one.',
        ),
      );
      expect(query.button('Acme')).toBeVisible();
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('creating an organization', () => {
    it('switches to the create form and back', async () => {
      await renderTask();

      await click(query.button('Create new organization'));
      expect(await query.heading.wait('Create organization')).toBeVisible();

      await click(query.button('Cancel'));
      expect(await query.heading.wait('Choose an organization')).toBeVisible();
    });

    it('starts on the create form, with no way back, when there is nothing to list', async () => {
      await renderTask(pending({ organizations: [] }));

      expect(await query.heading.wait('Create organization')).toBeVisible();
      expect(query.button.maybe('Cancel')).toBeNull();
    });

    it('makes the new organization active and finishes the task', async () => {
      const { fapi, navigate } = await renderTask(pending({ organizations: [] }));

      await type('Initech', await query.textbox.wait('Name'));
      await click(query.button('Create organization'));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/done'));
      expect(session(fapi)?.last_active_organization_id).toBe(fapi.memberships.at(-1)?.organization.id);
      expect(fapi.memberships.at(-1)?.organization.name).toBe('Initech');
    });

    it('keeps the form up, pending, after the create settles, and creates the organization once', async () => {
      const { fapi, navigate, clerk } = await renderTask(pending({ organizations: [] }));
      await type('Initech', await screen.findByRole('textbox', { name: 'Name' }));

      await click(screen.getByRole('button', { name: 'Create organization' }));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/done'));
      await activationSettled(clerk);

      const create = screen.getByRole('button', { name: 'Create organization' });
      expect(create).toHaveAttribute('aria-busy', 'true');
      await dispatch.click(create);
      await focus(query.textbox('Name'));
      await press.Enter();
      await act(tick);
      expect(fapi.memberships.filter(({ organization }) => organization.name === 'Initech')).toHaveLength(1);
    });

    it('creates nothing while signing out', async () => {
      const { navigate } = await renderTask(pending({ organizations: [] }));
      const creates = holdRequests('post', '/v1/organizations');
      await type('Initech', await screen.findByRole('textbox', { name: 'Name' }));
      const signOut = holdRequests('post', '/v1/client/sessions');

      await click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(signOut.requests).toHaveLength(1));
      const create = screen.getByRole('button', { name: 'Create organization' });
      await dispatch.click(create);
      await focus(query.textbox('Name'));
      await press.Enter();

      expect(create).toHaveAttribute('aria-disabled', 'true');
      expect(create).not.toHaveAttribute('aria-busy', 'true');
      signOut.release();
      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(creates.requests).toHaveLength(0);
      creates.release();
    });

    it('frees the card after the create when it lands on this page', async () => {
      await renderTask(pending({ organizations: [] }), undefined, window.location.href);

      await type('Initech', await screen.findByRole('textbox', { name: 'Name' }));
      await click(screen.getByRole('button', { name: 'Create organization' }));

      await waitFor(() => expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull());
    });

    it('sends the user on when the card holding the task drops it once the session has no task left', async () => {
      const fapi = serveFapi(pending({ organizations: [] }));
      const { navigate, container } = await renderWithClerk(<HostCard />);

      await type('Initech', await query.textbox.wait('Name'));
      await click(query.button('Create organization'));

      await waitFor(() => expect(session(fapi)?.status).toBe('active'));
      await waitFor(() => expect(container).toBeEmptyDOMElement());
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/done'));
    });

    it('fills the form from the organization creation defaults and shows their advisory', async () => {
      await renderTask(
        pending({
          organizations: [],
          environment: fapiEnvironment({
            organization_settings: {
              force_organization_selection: true,
              organization_creation_defaults: { enabled: true },
            },
          }),
          organizationCreationDefaults: {
            object: 'organization_creation_defaults',
            id: '',
            advisory: {
              code: 'organization_already_exists',
              severity: 'warning',
              meta: { organization_name: 'Initech', organization_domain: 'initech.com' },
            },
            form: { name: 'Initech', slug: 'initech', logo: null, blur_hash: null },
          },
        }),
      );

      expect(await query.textbox.wait('Name')).toHaveValue('Initech');
      expect(query.textbox('Slug')).toHaveValue('initech');
      expect(
        screen.getByText(
          'An organization already exists for the detected company name (Initech) and initech.com. Join by invitation.',
        ),
      ).toBeVisible();
    });

    it('offers no create button when the user cannot create organizations', async () => {
      await renderTask(pending({ createOrganizationEnabled: false }));

      expect(query.text('Join an existing organization')).toBeVisible();
      expect(query.button.maybe('Create new organization')).toBeNull();
    });

    it('explains that an invitation is needed when there is nothing to list and nothing to create', async () => {
      await renderTask(pending({ createOrganizationEnabled: false, organizations: [] }));

      expect(await query.heading.wait('You must belong to an organization')).toBeVisible();
      expect(query.text('Contact your organization admin for an invitation.')).toBeVisible();
    });
  });

  describe('signing out', () => {
    it('names the signed-in user and signs them out', async () => {
      const { fapi, navigate } = await renderTask();

      expect(query.text('Signed in as alice@example.com')).toBeVisible();
      await click(query.button('Sign out'));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
      expect(fapi.client.sessions).toHaveLength(0);
    });

    it('frees the card once signed out when the sign-out lands on this page', async () => {
      const { navigate } = await renderTask(pending(), { afterSignOutUrl: window.location.href });

      await click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(navigate).toHaveBeenCalled());

      await waitFor(() => expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull());
    });

    it('keeps the card up, pending, after the sign-out settles, until the page changes', async () => {
      const { navigate } = await renderTask();

      await click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
      await act(() => Promise.resolve());

      expect(screen.getByText('Signed in as alice@example.com')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Acme' })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('aria-disabled', 'true');
    });
  });
});
