import type { OrganizationJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { openDialog } from '../../../__tests__/feature/dialog';
import { dragFilesOver, dropFiles } from '../../../__tests__/feature/drag';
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
import { MosaicProvider } from '../../../mosaic-provider';
import { OrganizationProfileProvider } from '../organization-profile.provider';
import { OrganizationProfileDangerSection } from '../organization-profile-danger-section/organization-profile-danger-section';
import { OrganizationProfileGeneralPanel } from '../organization-profile-general-panel';
import { OrganizationProfileProfileSection } from '../organization-profile-profile-section/organization-profile-profile-section';

const acme = fapiOrganization({ id: 'org_1', name: 'Acme', slug: 'acme' });

function signedIn({
  organizations = [acme],
  permissions = ['org:sys_profile:manage'],
  activeOrganizationId = organizations[0]?.id ?? null,
  slugDisabled = false,
}: {
  organizations?: OrganizationJSON[];
  permissions?: string[];
  activeOrganizationId?: string | null;
  slugDisabled?: boolean;
} = {}) {
  const memberships = organizations.map(organization => fapiMembership(organization, { permissions }));
  const user = fapiUser({ id: 'user_1', first_name: 'Alice', organization_memberships: memberships });
  return {
    environment: fapiEnvironment({ organization_settings: { slug: { disabled: slugDisabled } } }),
    client: fapiClient([fapiSession({ id: 'sess_1', user, last_active_organization_id: activeOrganizationId })]),
    memberships,
  } satisfies FakeFapiSeed;
}

async function renderPanel(seed: FakeFapiSeed = signedIn()) {
  const fapi = serveFapi(seed);
  const view = await renderWithClerk(<OrganizationProfileGeneralPanel />);
  return { ...view, fapi };
}

describe('OrganizationProfileGeneralPanel', () => {
  describe('availability', () => {
    it('keeps the title and hides every section without an active organization', async () => {
      await renderPanel(signedIn({ activeOrganizationId: null }));
      expect(await screen.findByRole('heading', { name: 'General', level: 2 })).toBeVisible();
      expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
    });

    it('renders the given sections in order instead of the defaults', async () => {
      serveFapi(signedIn());
      await renderWithClerk(
        <OrganizationProfileGeneralPanel>
          <OrganizationProfileDangerSection />
          <OrganizationProfileProfileSection />
        </OrganizationProfileGeneralPanel>,
      );
      await query.heading.wait('Organization details');
      expect(screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)).toEqual([
        'Danger zone',
        'Organization details',
      ]);
    });

    it('shows the section fallback while the organization loads', async () => {
      serveFapi(signedIn());
      const loading = renderWithClerk(
        <OrganizationProfileGeneralPanel>
          <OrganizationProfileProfileSection fallback={<p>Loading details</p>} />
        </OrganizationProfileGeneralPanel>,
      );
      try {
        expect(query.text('Loading details')).toBeInTheDocument();
      } finally {
        await loading;
      }
      expect(await query.heading.wait('Organization details')).toBeVisible();
      expect(query.text.maybe('Loading details')).toBeNull();
    });

    it('shows details and danger but omits mutation controls without manage permission', async () => {
      await renderPanel(signedIn({ permissions: [] }));
      expect(await query.heading.wait('Organization details')).toBeVisible();
      expect(query.heading('Danger zone')).toBeVisible();
      expect(query.button('Copy slug')).toBeVisible();
      expect(query.button.maybe('Edit name')).toBeNull();
      expect(query.button.maybe('Edit slug')).toBeNull();
      expect(query.button.maybe('Upload')).toBeNull();
    });

    it('allows an empty slug to be edited without offering to copy it', async () => {
      await renderPanel(signedIn({ organizations: [fapiOrganization({ id: 'org_1', name: 'Acme', slug: '' })] }));
      expect(await query.button.wait('Edit slug')).toBeVisible();
      expect(query.button.maybe('Copy slug')).toBeNull();
    });

    it('omits the slug row when disabled', async () => {
      await renderPanel(signedIn({ slugDisabled: true }));
      expect(await query.heading.wait('Organization details')).toBeVisible();
      expect(query.text.maybe('Slug')).toBeNull();
      expect(query.button.maybe('Edit slug')).toBeNull();
    });

    it.todo('shows verified domains when enabled and the member can read them');
  });

  describe('leave', () => {
    it('sends the user to the provider url after leaving from the default sections', async () => {
      const fapi = serveFapi(signedIn());
      const { navigate } = await renderWithClerk(
        <OrganizationProfileProvider afterLeaveOrganizationUrl='/organizations'>
          <OrganizationProfileGeneralPanel />
        </OrganizationProfileProvider>,
      );
      const dialog = await openDialog(await query.button.wait('Leave organization'), {
        role: 'alertdialog',
      });

      await type('Acme', within(dialog).getByRole('textbox'));
      await click(within(dialog).getByRole('button', { name: 'Leave organization' }));

      await waitFor(() => expect(fapi.memberships).toHaveLength(0));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith('/organizations'));
    });
  });

  describe('edit name', () => {
    it('updates only the changed name and shows the refreshed value', async () => {
      const { fapi } = await renderPanel();
      const dialog = await openDialog(await query.button.wait('Edit name'));
      await clear(within(dialog).getByRole('textbox', { name: 'Name' }));
      await type('Acme Inc', within(dialog).getByRole('textbox', { name: 'Name' }));
      const update = holdRequests('post', '/v1/organizations/:organizationId');
      await click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(update.requests).toHaveLength(1));
      const body = new URLSearchParams(await update.requests[0]?.text());
      expect(body.get('name')).toBe('Acme Inc');
      expect(body.has('slug')).toBe(false);
      update.release();
      await waitFor(() => expect(fapi.memberships[0]?.organization.name).toBe('Acme Inc'));
      await waitFor(() => expect(query.text('Acme Inc')).toBeVisible());
    });

    it('keeps focus on the name field while saving', async () => {
      await renderPanel();
      const dialog = await openDialog(await query.button.wait('Edit name'));
      const input = within(dialog).getByRole('textbox', { name: 'Name' });
      await type(' Inc', input);
      const update = holdRequests('post', '/v1/organizations/:organizationId');
      await press.Enter();
      await waitFor(() => expect(update.requests).toHaveLength(1));
      expect(input).toHaveFocus();
      update.release();
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      await waitFor(() => expect(query.text('Acme Inc')).toBeVisible());
    });

    it('drops an open edit when the organization changes', async () => {
      const other = fapiOrganization({ id: 'org_2', name: 'Other' });
      const { clerk } = await renderPanel(signedIn({ organizations: [acme, other] }));
      const dialog = await openDialog(await query.button.wait('Edit name'));
      await type(' changed', within(dialog).getByRole('textbox', { name: 'Name' }));
      await act(() => clerk.setActive({ organization: other.id }));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      await click(await query.button.wait('Edit name'));
      expect(within(query.dialog()).getByRole('textbox', { name: 'Name' })).toHaveValue('Other');
    });

    it('keeps a failed name draft and a field error, then resets after cancel', async () => {
      await renderPanel();
      const dialog = await openDialog(await query.button.wait('Edit name'));
      const field = within(dialog).getByRole('textbox', { name: 'Name' });
      await clear(field);
      await type('Rejected', field);
      const update = holdRequests('post', '/v1/organizations/:organizationId');
      await click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: 'Save changes' })).toHaveAttribute('aria-busy', 'true'),
      );
      await click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(dialog).toBeVisible();
      update.fail('form_param_invalid', 'Name is unavailable', 'name');
      await waitFor(() => expect(within(dialog).getByText('Name is unavailable')).toBeVisible());
      expect(field).toHaveValue('Rejected');
      await click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      const reopened = await openDialog(query.button('Edit name'));
      expect(within(reopened).getByRole('textbox', { name: 'Name' })).toHaveValue('Acme');
      await clear(within(reopened).getByRole('textbox', { name: 'Name' }));
      await type('Acme retry', within(reopened).getByRole('textbox', { name: 'Name' }));
      const retry = serveFapi(signedIn());
      await click(within(reopened).getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(retry.memberships[0]?.organization.name).toBe('Acme retry'));
    });

    it('keeps the name field accessible with a visually hidden label', async () => {
      await renderPanel();
      const trigger = await query.button.wait('Edit name');
      await click(trigger);
      const dialog = query.dialog('Edit name');
      const field = within(dialog).getByRole('textbox', { name: 'Name' });
      await waitFor(() => expect(field).toBeVisible());
      await waitFor(() => expect(field).toHaveFocus());
      expect(within(dialog).getByText('Name')).toHaveAttribute('data-visually-hidden', '');
      await click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    });

    it('requires a nonblank changed name before saving', async () => {
      await renderPanel();
      const dialog = await openDialog(await query.button.wait('Edit name'), {
        name: 'Edit name',
      });
      const field = within(dialog).getByRole('textbox', { name: 'Name' });
      await clear(field);
      await type('   ', field);
      expect(within(dialog).getByRole('button', { name: 'Save changes' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('shows the generic fallback for an unknown name error', async () => {
      await renderPanel();
      const dialog = await openDialog(await query.button.wait('Edit name'), {
        name: 'Edit name',
      });
      const field = within(dialog).getByRole('textbox', { name: 'Name' });
      await type(' changed', field);
      const update = holdRequests('post', '/v1/organizations/:organizationId');
      await click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(update.requests).toHaveLength(1));
      update.fail('', '');
      await waitFor(() =>
        expect(within(dialog).getByRole('alert')).toHaveTextContent('Something went wrong. Please try again.'),
      );
      expect(field).toBeValid();
    });
  });

  describe('edit slug', () => {
    it('clears the slug while preserving the current name', async () => {
      const { fapi } = await renderPanel();
      const dialog = await openDialog(await query.button.wait('Edit slug'));
      await clear(within(dialog).getByRole('textbox', { name: 'Slug' }));
      const update = holdRequests('post', '/v1/organizations/:organizationId');
      await click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(update.requests).toHaveLength(1));
      const body = new URLSearchParams(await update.requests[0]?.text());
      expect(body.get('slug')).toBe('');
      expect(body.get('name')).toBe('Acme');
      update.release();
      await waitFor(() => expect(fapi.memberships[0]?.organization.slug).toBe(''));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      expect(fapi.memberships[0]?.organization.name).toBe('Acme');
    });

    it('keeps focus on the slug field while saving', async () => {
      await renderPanel();
      const dialog = await openDialog(await query.button.wait('Edit slug'));
      const input = within(dialog).getByRole('textbox', { name: 'Slug' });
      await type('-inc', input);
      const update = holdRequests('post', '/v1/organizations/:organizationId');
      await press.Enter();
      await waitFor(() => expect(update.requests).toHaveLength(1));
      expect(input).toHaveFocus();
      update.release();
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      await waitFor(() => expect(query.text('acme-inc')).toBeVisible());
    });

    it('keeps the slug field accessible with hidden label and explanatory copy', async () => {
      await renderPanel();
      const trigger = await query.button.wait('Edit slug');
      await click(trigger);
      const dialog = query.dialog('Edit slug');
      const field = within(dialog).getByRole('textbox', { name: 'Slug' });
      await waitFor(() => expect(field).toBeVisible());
      await waitFor(() => expect(field).toHaveFocus());
      expect(within(dialog).getByText('Slug')).toHaveAttribute('data-visually-hidden', '');
      expect(
        within(dialog).getByText(
          'A unique identifier used in organization URLs. Changing it may break existing links.',
        ),
      ).toBeVisible();
      await type('-draft', field);
      await click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      await click(trigger);
      expect(within(query.dialog()).getByRole('textbox', { name: 'Slug' })).toHaveValue('acme');
    });

    it('shows a slug-specific FAPI error at the field and keeps the draft', async () => {
      await renderPanel();
      const dialog = await openDialog(await query.button.wait('Edit slug'), {
        name: 'Edit slug',
      });
      const field = within(dialog).getByRole('textbox', { name: 'Slug' });
      await type('-new', field);
      const update = holdRequests('post', '/v1/organizations/:organizationId');
      await click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(update.requests).toHaveLength(1));
      update.fail('form_param_invalid', 'Slug is taken', 'slug');
      await waitFor(() => expect(within(dialog).getByText('Slug is taken')).toBeVisible());
      expect(field).toHaveValue('acme-new');
      expect(field).toBeInvalid();
    });

    it('localizes a global slug error and saves the retained draft on retry', async () => {
      serveFapi(signedIn());
      await renderWithClerk(
        <MosaicProvider
          localization={{ locale: 'fr-FR', overrides: { 'errors.slug_taken': 'Ce slug est indisponible.' } }}
        >
          <OrganizationProfileGeneralPanel />
        </MosaicProvider>,
      );
      const dialog = await openDialog(await query.button.wait('Edit slug'));
      const field = within(dialog).getByRole('textbox', { name: 'Slug' });
      await clear(field);
      await type('new-slug', field);
      const update = holdRequests('post', '/v1/organizations/:organizationId');
      await click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(update.requests).toHaveLength(1));
      update.fail('slug_taken', 'Server copy');
      await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Ce slug est indisponible.'));
      expect(field).toHaveValue('new-slug');
      const retry = serveFapi(signedIn());
      await click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(retry.memberships[0]?.organization.slug).toBe('new-slug'));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    });
  });

  describe('logo', () => {
    it('uploads and removes a logo while holding each pending action', async () => {
      const { container, fapi } = await renderPanel();
      const input = container.querySelector<HTMLInputElement>('input[type="file"]');
      if (!input) {
        throw new Error('Logo upload input is missing');
      }
      const uploadRequest = holdRequests('post', '/v1/organizations/:organizationId/logo');
      await upload(input, await imageFile('logo.png'));
      await saveCrop('Adjust logo');
      await waitFor(() => expect(uploadRequest.requests).toHaveLength(1));
      expect(query.button('Upload')).toBeDisabled();
      expect(query.button.maybe('Manage logo')).toBeNull();
      expect(input).toBeDisabled();
      uploadRequest.release();
      await waitFor(() => expect(fapi.memberships[0]?.organization.has_image).toBe(true));
      const manage = await query.button.wait('Manage logo');
      await click(manage);
      const remove = holdRequests('post', '/v1/organizations/:organizationId/logo');
      await click(await query.menuitem.wait('Remove logo'));
      await waitFor(() => expect(remove.requests).toHaveLength(1));
      expect(manage).toBeEnabled();
      expect(input).toBeDisabled();
      await click(manage);
      await click(query.menuitem('Remove logo'));
      expect(remove.requests).toHaveLength(1);
      remove.release();
      await waitFor(() => expect(fapi.memberships[0]?.organization.has_image).toBe(false));
      expect(await query.button.wait('Upload')).toBeVisible();
    });

    it('marks the row while a file is dragged over it and uploads the file dropped on it', async () => {
      const { fapi } = await renderPanel();
      const row = await query.text.wait('Logo');
      const file = await imageFile('logo.png');

      dragFilesOver(row, file);
      expect(row.closest('[data-dragging]')).not.toBeNull();

      dropFiles(row, file);
      expect(row.closest('[data-dragging]')).toBeNull();
      await saveCrop('Adjust logo');
      await waitFor(() => expect(fapi.memberships[0]?.organization.has_image).toBe(true));
    });

    it('ignores a file dragged over the logo without manage permission', async () => {
      await renderPanel(signedIn({ permissions: [] }));
      const uploadRequest = holdRequests('post', '/v1/organizations/:organizationId/logo');
      const row = await query.text.wait('Logo');
      const file = new File(['image'], 'logo.png', { type: 'image/png' });

      dragFilesOver(row, file);
      expect(row.closest('[data-dragging]')).toBeNull();

      dropFiles(row, file);
      expect(uploadRequest.requests).toHaveLength(0);
      uploadRequest.release();
    });

    it('localizes an oversized image rejection without sending a request', async () => {
      serveFapi(signedIn());
      const { container } = await renderWithClerk(
        <MosaicProvider
          localization={{ locale: 'fr-FR', overrides: { 'errors.avatar_file_size_exceeded': 'Image trop grande.' } }}
        >
          <OrganizationProfileGeneralPanel />
        </MosaicProvider>,
      );
      const input = container.querySelector<HTMLInputElement>('input[type="file"]');
      if (!input) {
        throw new Error('Logo upload input is missing');
      }
      const uploadRequest = holdRequests('post', '/v1/organizations/:organizationId/logo');
      await upload(input, new File([new Uint8Array(10 * 1000 * 1000 + 1)], 'logo.png', { type: 'image/png' }));
      await waitFor(() => expect(query.text('Image trop grande.')).toBeVisible());
      expect(uploadRequest.requests).toHaveLength(0);
      uploadRequest.release();
    });

    it('rolls back a rejected logo preview and permits another upload', async () => {
      const { container } = await renderPanel();
      const input = container.querySelector<HTMLInputElement>('input[type="file"]');
      if (!input) {
        throw new Error('Logo upload input is missing');
      }
      expect(container.querySelector('img[alt="Acme"]')).toBeNull();
      const uploadRequest = holdRequests('post', '/v1/organizations/:organizationId/logo');
      await upload(input, await imageFile('logo.png'));
      await saveCrop('Adjust logo');
      await waitFor(() => expect(uploadRequest.requests).toHaveLength(1));
      await waitFor(() => expect(container.querySelector('img[alt="Acme"]')?.getAttribute('src')).toMatch(/^blob:/));
      uploadRequest.fail('image_invalid', 'Server rejected logo');
      await waitFor(() => expect(query.button('Upload')).toBeVisible());
      await waitFor(() => expect(query.text('Server rejected logo')).toBeVisible());
      await waitFor(() => expect(container.querySelector('img[alt="Acme"]')).toBeNull());
      const retry = serveFapi(signedIn());
      await upload(input, await imageFile('second.png'));
      await saveCrop('Adjust logo');
      await waitFor(() => expect(retry.memberships[0]?.organization.has_image).toBe(true));
      expect(await query.button.wait('Manage logo')).toBeVisible();
    });
  });
});
