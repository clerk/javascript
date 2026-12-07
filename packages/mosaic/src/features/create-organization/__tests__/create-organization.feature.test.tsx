import type { RoleJSON } from '@clerk/shared/types';
import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { dropFiles } from '../../../__tests__/feature/drag';
import { type FakeFapiSeed, holdRequests, serveFapi } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnvironment,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { imageFile, saveCrop } from '../../../__tests__/feature/image';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { clear, click, press, query, type, upload } from '../../../__tests__/testing';
import type { CreateOrganizationProps } from '../create-organization';
import { CreateOrganization } from '../create-organization';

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

type EnvironmentOverrides = Parameters<typeof fapiEnvironment>[0];

function signedIn(environment: EnvironmentOverrides = {}): FakeFapiSeed {
  const alice = fapiUser({ id: 'user_1', first_name: 'Alice' });
  return {
    environment: fapiEnvironment({
      display_config: { after_create_organization_url: '/dashboard' },
      ...environment,
    }),
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice })]),
    roles: [adminRole, memberRole],
  };
}

async function renderCreateOrganization(seed: FakeFapiSeed = signedIn(), props: CreateOrganizationProps = {}) {
  const fapi = serveFapi(seed);
  const view = await renderWithClerk(<CreateOrganization {...props} />);
  return { ...view, fapi };
}

async function create(name: string) {
  await type(name, await query.textbox.wait('Name'));
  await click(query.button('Create organization'));
}

const activeOrganizationId = (fapi: ReturnType<typeof serveFapi>) =>
  fapi.client.sessions.find(session => session.id === 'sess_1')?.last_active_organization_id;

describe('CreateOrganization', () => {
  describe('availability', () => {
    it('renders nothing when nobody is signed in', async () => {
      const { container } = await renderCreateOrganization({ client: fapiClient() });

      await waitFor(() => expect(container).toBeEmptyDOMElement());
    });

    it('renders the fallback until Clerk loads', async () => {
      serveFapi(signedIn());
      const view = renderWithClerk(<CreateOrganization fallback={<p>Loading…</p>} />);

      expect(await query.text.wait('Loading…')).toBeVisible();
      await view;
      expect(await query.heading.wait('Create organization')).toBeVisible();
      expect(query.text.maybe('Loading…')).toBeNull();
    });
  });

  describe('creating an organization', () => {
    it('creates the organization from the name and the slug it suggests, then makes it active', async () => {
      const { fapi } = await renderCreateOrganization();

      await type('Acme Inc', await query.textbox.wait('Name'));
      expect(query.textbox('Slug')).toHaveValue('acme-inc');
      await click(query.button('Create organization'));

      expect(await query.heading.wait('Invite new members')).toBeVisible();
      const [membership] = fapi.memberships;
      expect(membership?.organization).toMatchObject({ name: 'Acme Inc', slug: 'acme-inc' });
      expect(activeOrganizationId(fapi)).toBe(membership?.organization.id);
    });

    it('keeps the submit button disabled until a name is entered', async () => {
      await renderCreateOrganization();

      expect(await query.button.wait('Create organization')).toHaveAttribute('aria-disabled', 'true');
    });

    it('leaves the slug out when the instance does not use slugs', async () => {
      const { fapi } = await renderCreateOrganization(
        signedIn({ organization_settings: { slug: { disabled: true } } }),
      );

      await create('Acme Inc');

      expect(query.textbox.maybe('Slug')).toBeNull();
      expect(await query.heading.wait('Invite new members')).toBeVisible();
      expect(fapi.memberships[0]?.organization.slug).toBe('');
    });

    it('rejects a slug with characters a slug cannot hold', async () => {
      const { fapi } = await renderCreateOrganization();

      await type('Acme', await query.textbox.wait('Name'));
      const slug = query.textbox('Slug');
      await clear(slug);
      await type('Acme Inc', slug);
      await press.Tab();

      expect(await query.text.wait('Use lowercase letters, numbers and hyphens only.')).toBeVisible();
      await click(query.button('Create organization'));
      expect(fapi.memberships).toEqual([]);
    });

    it('shows the server error on the slug and stays on the form', async () => {
      const seed = signedIn();
      seed.memberships = [fapiMembership(fapiOrganization({ id: 'org_taken', name: 'Taken', slug: 'acme' }))];
      await renderCreateOrganization(seed);

      await create('Acme');

      expect(await query.text.wait('This slug is taken. Please try another.')).toBeVisible();
      expect(query.heading('Create organization')).toBeVisible();
    });

    it('holds the form while the organization is being created', async () => {
      await renderCreateOrganization();
      const hold = holdRequests('post', '/v1/organizations');

      await create('Acme');

      await waitFor(() => expect(query.textbox('Name')).toHaveAttribute('aria-disabled', 'true'));
      hold.release();
      expect(await query.heading.wait('Invite new members')).toBeVisible();
    });

    it('shows an error that names no field above the form and keeps the values', async () => {
      const { fapi } = await renderCreateOrganization();
      const hold = holdRequests('post', '/v1/organizations');

      await create('Acme');
      hold.fail('organization_quota_exceeded', 'You have reached your limit of organizations.');

      await waitFor(() => expect(query.alert()).toHaveTextContent('You have reached your limit of organizations.'));
      expect(query.textbox('Name')).toHaveValue('Acme');
      expect(fapi.memberships).toEqual([]);
    });

    it('uploads the chosen logo to the new organization', async () => {
      const { fapi } = await renderCreateOrganization();
      const input = await waitFor(() => {
        const element = document.querySelector<HTMLInputElement>('input[type="file"]');
        expect(element).not.toBeNull();
        return element as HTMLInputElement;
      });

      await upload(input, await imageFile('logo.png'));
      await saveCrop('Adjust logo');
      await create('Acme');

      expect(await query.heading.wait('Invite new members')).toBeVisible();
      expect(fapi.memberships[0]?.organization.has_image).toBe(true);
    });

    it('swaps the upload button for a menu once a logo is chosen, and back when it is removed', async () => {
      await renderCreateOrganization();
      const row = await query.text.wait('Logo');

      dropFiles(row, await imageFile('logo.png'));
      await saveCrop('Adjust logo');

      expect(query.button.maybe('Upload')).toBeNull();
      await click(query.button('Manage logo'));
      expect(await query.menuitem.wait('Change logo')).toBeVisible();
      await click(query.menuitem('Remove logo'));

      expect(await query.button.wait('Upload')).toBeVisible();
      expect(query.button.maybe('Manage logo')).toBeNull();
    });

    it('opens the file picker when the Logo label is clicked', async () => {
      const { container } = await renderCreateOrganization();
      const label = await query.text.wait('Logo');
      const picker = container.querySelector('input[type="file"]');
      let opened = false;
      picker?.addEventListener('click', event => {
        opened = true;
        event.preventDefault();
      });

      await click(label);

      expect(opened).toBe(true);
    });
  });

  describe('finishing', () => {
    it('skips the invitations and follows afterCreateOrganizationUrl when skipInvitationScreen is set', async () => {
      const { navigate } = await renderCreateOrganization(signedIn(), {
        skipInvitationScreen: true,
        afterCreateOrganizationUrl: '/orgs/:slug',
      });

      await create('Acme Inc');

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/orgs/acme-inc'));
      expect(query.heading.maybe('Invite new members')).toBeNull();
    });

    it('skips the invitations when the organization holds a single member', async () => {
      const { navigate } = await renderCreateOrganization(
        signedIn({
          organization_settings: {
            enabled: true,
            max_allowed_memberships: 1,
            force_organization_selection: false,
            actions: { admin_delete: true },
            domains: { enabled: false, enrollment_modes: [], default_role: null },
            slug: { disabled: false },
            organization_creation_defaults: { enabled: false },
          },
        }),
      );

      await create('Acme');

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
    });

    it('goes to the instance after-create url when the invitations are skipped', async () => {
      const { fapi, navigate } = await renderCreateOrganization();

      await create('Acme');
      await click(await query.button.wait('Skip'));

      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
      expect(fapi.organizationInvitations).toEqual([]);
    });
  });

  describe('starting over', () => {
    it('returns to an empty form when no after-create url is set', async () => {
      const { navigate } = await renderCreateOrganization(
        signedIn({ display_config: { after_create_organization_url: '' } }),
      );

      await create('Acme');
      await click(await query.button.wait('Skip'));

      expect(await query.textbox.wait('Name')).toHaveValue('');
      expect(query.textbox('Slug')).toHaveValue('');
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('inviting members', () => {
    it('sends invitations to the new organization, then finishes', async () => {
      const { fapi, navigate } = await renderCreateOrganization();

      await create('Acme');
      const email = await query.textbox.wait('Email');
      await type('grace@example.com\n', email);
      await click(query.combobox(/Role/));
      await click(await query.option.wait('Member'));
      await click(query.button('Send invitations'));

      expect(await query.heading.wait('Invitations sent')).toBeVisible();
      expect(fapi.organizationInvitations.map(item => [item.email_address, item.role])).toEqual([
        ['grace@example.com', 'org:member'],
      ]);
      await click(query.button('Finish'));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
    });

    it('sends a valid address still in the input', async () => {
      const { fapi } = await renderCreateOrganization();

      await create('Acme');
      const role = await query.combobox.wait(/Role/);
      await waitFor(() => expect(role).toBeEnabled());
      await click(role);
      await click(await query.option.wait('Member'));
      await type('grace@example.com', query.textbox('Email'));
      await click(query.button('Send invitations'));

      expect(await query.heading.wait('Invitations sent')).toBeVisible();
      expect(fapi.organizationInvitations.map(item => [item.email_address, item.role])).toEqual([
        ['grace@example.com', 'org:member'],
      ]);
    });

    it('starts on the instance default role', async () => {
      await renderCreateOrganization(
        signedIn({
          organization_settings: {
            enabled: true,
            max_allowed_memberships: 5,
            force_organization_selection: false,
            actions: { admin_delete: true },
            domains: { enabled: false, enrollment_modes: [], default_role: 'org:member' },
            slug: { disabled: false },
            organization_creation_defaults: { enabled: false },
          },
        }),
      );

      await create('Acme');

      const role = await query.combobox.wait(/Role/);
      await waitFor(() => expect(role).toHaveTextContent('Member'));
    });

    it('keeps the step open and reports a failed invitation', async () => {
      await renderCreateOrganization();

      await create('Acme');
      await type('grace@example.com\n', await query.textbox.wait('Email'));
      await click(query.combobox(/Role/));
      await click(await query.option.wait('Admin'));
      const hold = holdRequests('post', '/v1/organizations/:organizationId/invitations/bulk');
      await click(query.button('Send invitations'));
      hold.fail('bulk_size_exceeded');

      await waitFor(() =>
        expect(query.alert()).toHaveTextContent('You can invite up to 50 email addresses at a time.'),
      );
      expect(query.heading('Invite new members')).toBeVisible();
    });
  });
});
