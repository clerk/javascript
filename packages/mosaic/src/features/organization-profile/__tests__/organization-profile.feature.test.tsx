import type { OrganizationAccessPolicyJSON, RoleJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { openDialog } from '../../../__tests__/feature/dialog';
import { fapiUrl, holdRequests, serveFapi, worker } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEnterpriseConnection,
  fapiEnvironment,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { useModal } from '../../../modals/use-modal';
import { useVirtualEntries } from '../../../routing/virtual-store';
import { OrganizationProfile } from '../organization-profile';
import { organizationProfileModal } from '../organization-profile.modal';

const formString = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : '');

const acme = fapiOrganization({ id: 'org_1', name: 'Acme', slug: 'acme' });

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

function serve({
  permissions = ['org:sys_memberships:read'],
  orgAPIKeysEnabled = false,
  activeOrganizationId = acme.id,
  selfServeConnections = false,
  enterpriseConnections = [],
}: {
  permissions?: string[];
  orgAPIKeysEnabled?: boolean;
  activeOrganizationId?: string | null;
  selfServeConnections?: boolean;
  enterpriseConnections?: ReturnType<typeof fapiEnterpriseConnection>[];
} = {}) {
  const org = selfServeConnections
    ? { ...acme, self_serve_sso_enabled: true, self_serve_directory_sync_enabled: true }
    : acme;
  const memberships = [fapiMembership(org, { permissions })];
  const user = fapiUser({ id: 'user_1', first_name: 'Alice', organization_memberships: memberships });
  return serveFapi({
    environment: fapiEnvironment({
      api_keys_settings: { user_api_keys_enabled: false, orgs_api_keys_enabled: orgAPIKeysEnabled },
    }),
    client: fapiClient([fapiSession({ id: 'sess_1', user, last_active_organization_id: activeOrganizationId })]),
    memberships,
    roles: [adminRole, memberRole],
    enterpriseConnections,
  });
}

beforeAll(() => page.viewport(1280, 800));

function profileNav() {
  return within(screen.getByRole('navigation', { name: 'Organization' }));
}

function tabNames() {
  return profileNav()
    .getAllByRole('tab')
    .map(tab => tab.textContent);
}

function Entry({ base }: { base: string }) {
  return <output data-testid='entry'>{JSON.stringify(useVirtualEntries().get(base) ?? null)}</output>;
}

const entry = () => JSON.parse(screen.getByTestId('entry').textContent ?? 'null');

function OpenProfile({ page }: { page: string }) {
  const profile = useModal(organizationProfileModal);
  return <button onClick={() => profile.open({ page })}>Open profile</button>;
}

describe('OrganizationProfile', () => {
  it('shows the fallback while Clerk loads, then the general page', async () => {
    serve();
    const environment = holdRequests('get', '/v1/environment');
    const rendering = renderWithClerk(<OrganizationProfile fallback={<p>Loading profile</p>} />);
    expect(await screen.findByText('Loading profile')).toBeVisible();
    environment.release();
    await rendering;
    expect(screen.queryByText('Loading profile')).toBeNull();
    expect(profileNav().getByRole('tab', { name: 'General' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 3, name: 'General' })).toBeVisible();
  });

  it('shows the other pages while the Security check loads, then adds Security', async () => {
    serve({
      permissions: ['org:sys_entconns_sso_bypass:manage'],
      enterpriseConnections: [fapiEnterpriseConnection({ id: 'ent_1', organization_id: acme.id })],
    });
    const connections = holdRequests('get', '/v1/organizations/:organizationId/enterprise_connections');
    await renderWithClerk(<OrganizationProfile />);
    await waitFor(() => expect(connections.requests.length).toBeGreaterThan(0));

    expect(await screen.findByRole('heading', { level: 3, name: 'General' })).toBeVisible();
    expect(tabNames()).toEqual(['General']);

    connections.release();

    await waitFor(() => expect(tabNames()).toEqual(['General', 'Security']));
  });

  it('renders nothing without an active organization', async () => {
    serve({ activeOrganizationId: null });
    await renderWithClerk(<OrganizationProfile fallback={<p>Loading profile</p>} />);
    expect(screen.queryByRole('navigation', { name: 'Organization' })).toBeNull();
    expect(screen.queryByText('Loading profile')).toBeNull();
  });

  it("adds the provider's organization pages", async () => {
    serve();
    await renderWithClerk(<OrganizationProfile />, undefined, undefined, undefined, {
      userProfileProps: { customPages: [{ path: 'usage', label: 'Usage', content: <p>Usage</p> }] },
      organizationProfileProps: { customPages: [{ path: 'audit', label: 'Audit log', content: <p>Audit</p> }] },
    });
    expect(tabNames()).toEqual(['General', 'Members', 'Audit log']);
  });

  it('renders nothing when signed out', async () => {
    const fapi = serve();
    fapi.client = fapiClient();
    await renderWithClerk(<OrganizationProfile fallback={<p>Loading profile</p>} />);
    expect(screen.queryByRole('navigation', { name: 'Organization' })).toBeNull();
    expect(screen.queryByText('Loading profile')).toBeNull();
  });

  it.each([
    { permissions: [], tabs: ['General'] },
    { permissions: ['org:sys_memberships:read'], tabs: ['General', 'Members'] },
    { permissions: ['org:sys_memberships:manage'], tabs: ['General', 'Members'] },
  ])('lists members only with a memberships permission: $permissions', async ({ permissions, tabs }) => {
    serve({ permissions });
    await renderWithClerk(<OrganizationProfile />);
    expect(tabNames()).toEqual(tabs);
  });

  it.each([
    { orgAPIKeysEnabled: false, permissions: ['org:sys_api_keys:read'], tabs: ['General'] },
    { orgAPIKeysEnabled: true, permissions: [], tabs: ['General'] },
    { orgAPIKeysEnabled: true, permissions: ['org:sys_api_keys:read'], tabs: ['General', 'API Keys'] },
  ])(
    'lists API keys only when organization API keys are enabled and permitted: $orgAPIKeysEnabled $permissions',
    async ({ orgAPIKeysEnabled, permissions, tabs }) => {
      serve({ orgAPIKeysEnabled, permissions });
      await renderWithClerk(<OrganizationProfile />);
      expect(tabNames()).toEqual(tabs);
    },
  );

  it.each([
    { hide: true, tabs: ['General'] },
    { hide: false, tabs: ['General', 'API Keys'] },
  ])('lists API keys only when they are not hidden: $hide', async ({ hide, tabs }) => {
    serve({ orgAPIKeysEnabled: true, permissions: ['org:sys_api_keys:read'] });
    await renderWithClerk(<OrganizationProfile apiKeysProps={{ hide }} />);
    expect(tabNames()).toEqual(tabs);
  });

  it('loads a policy from FAPI, saves an edit, and refreshes the Access list', async () => {
    serve({ permissions: ['org:sys_domains:read', 'org:sys_domains:manage'] });
    const path = fapiUrl('/v1/organizations/org_1/access_policies');
    let policy: OrganizationAccessPolicyJSON = {
      object: 'organization_access_policy',
      id: 'policy_1',
      organization_id: acme.id,
      default: false,
      domains: [{ name: 'acme.example', affiliation_verified: true, ownership_verified: true }],
      enrollment_mode: 'invitation_only',
      authentication: null,
      status: null,
      created_at: Date.now(),
      updated_at: Date.now(),
    };
    worker.use(
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections'), () => HttpResponse.json({ response: [] })),
      http.get(path, () => HttpResponse.json({ response: { data: [policy], total_count: 1 } })),
      http.get(`${path}/policy_1`, () => HttpResponse.json({ response: policy })),
      http.post(`${path}/policy_1`, async ({ request }) => {
        expect(new URL(request.url).searchParams.get('_method')).toBe('PATCH');
        const body = await request.formData();
        expect(body.get('enrollment_mode')).toBe('request_access');
        expect(body.has('status')).toBe(false);
        policy = { ...policy, enrollment_mode: 'request_access' };
        return HttpResponse.json({ response: policy });
      }),
    );

    await renderWithClerk(<OrganizationProfile />);
    const user = userEvent.setup();
    await user.click(await profileNav().findByRole('tab', { name: 'Access' }));
    const row = await screen.findByRole('row', { name: /acme.example/ });
    await user.click(within(row).getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage' }));
    await user.click(await screen.findByRole('radio', { name: 'Request access' }));
    expect(screen.getByRole('heading', { name: 'Manage policy' }).closest('.cl-profile-sub-page-title')).toBeTruthy();
    const save = screen.getByRole('button', { name: 'Save changes' });
    expect(save.closest('.cl-profile-content-footer')).toBeTruthy();
    await user.click(save);
    expect(await screen.findByRole('row', { name: /acme.example.*Request access/ })).toBeVisible();
    expect(document.querySelector('.cl-profile-content-footer')).toBeNull();
  });

  it('lists and manages a directory linked to a live SSO connection', async () => {
    serve({ permissions: ['org:sys_domains:read', 'org:sys_entconns:manage'], selfServeConnections: true });
    worker.use(
      http.get(fapiUrl('/v1/organizations/org_1/access_policies'), () =>
        HttpResponse.json({ response: { data: [], total_count: 0 } }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections'), () =>
        HttpResponse.json({
          response: [fapiEnterpriseConnection({ id: 'ent_1', name: 'Engineering SSO', organization_id: acme.id })],
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/domains'), () =>
        HttpResponse.json({ response: { data: [], total_count: 0 } }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_1/directory'), () =>
        HttpResponse.json({
          response: {
            object: 'directory',
            id: 'dir_1',
            name: 'Engineering directory',
            enterprise_connection_id: 'ent_1',
            endpoint_url: 'https://example.com/scim',
            provider: 'okta',
            enabled: true,
            group_role_mapping_enabled: false,
            attribute_mapping: {},
            created_at: 1,
            updated_at: 1,
          },
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_1/directory/groups'), () =>
        HttpResponse.json({
          response: {
            data: [],
            cursor: { starting_after: null, ending_before: null, has_next_page: false },
          },
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_1/directory/group_role_mappings'), () =>
        HttpResponse.json({
          response: {
            data: [],
            total_count: 0,
            default_role: null,
          },
        }),
      ),
    );
    await renderWithClerk(<OrganizationProfile />);
    const user = userEvent.setup();
    await user.click(await profileNav().findByRole('tab', { name: 'Access' }));
    await user.click(await screen.findByRole('tab', { name: 'Connections' }));
    const row = await screen.findByRole('row', { name: /Engineering SSO/ });
    expect(within(row).getByText('Active')).toBeVisible();
    const directory = await screen.findByRole('row', { name: /Engineering directory/ });
    await user.click(within(directory).getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage' }));
    expect(await screen.findByDisplayValue('https://example.com/scim')).toBeVisible();
  });

  it('merges enterprise_sso and verified policy domains into eligibleSsoDomains while excluding taken domains', async () => {
    serve({
      permissions: ['org:sys_domains:read', 'org:sys_domains:manage', 'org:sys_entconns:manage'],
      selfServeConnections: true,
    });
    const policy: OrganizationAccessPolicyJSON = {
      object: 'organization_access_policy',
      id: 'policy_verified',
      organization_id: acme.id,
      default: false,
      domains: [{ name: 'policy-verified.example', affiliation_verified: true, ownership_verified: true }],
      enrollment_mode: 'invitation_only',
      status: null,
      authentication: null,
      created_at: Date.now(),
      updated_at: Date.now(),
    };
    worker.use(
      http.get(fapiUrl('/v1/organizations/org_1/access_policies'), () =>
        HttpResponse.json({ response: { data: [policy], total_count: 1 } }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections'), () =>
        HttpResponse.json({
          response: [
            {
              ...fapiEnterpriseConnection({ id: 'ent_taken', name: 'Existing SSO', organization_id: acme.id }),
              domains: ['taken.example'],
            },
          ],
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/domains'), () =>
        HttpResponse.json({
          response: {
            data: [
              {
                object: 'organization_domain',
                id: 'dom_taken',
                organization_id: acme.id,
                name: 'taken.example',
                enrollment_mode: 'enterprise_sso',
                affiliation_email_address: null,
                total_pending_invitations: 0,
                total_pending_suggestions: 0,
                created_at: 1,
                updated_at: 1,
                verification: null,
                ownership_verification: {
                  status: 'verified',
                  strategy: 'txt',
                  attempts: 1,
                  expires_at: null,
                  verified_at: 1,
                  txt_record_name: null,
                  txt_record_value: null,
                },
              },
              {
                object: 'organization_domain',
                id: 'dom_available',
                organization_id: acme.id,
                name: 'available.example',
                enrollment_mode: 'enterprise_sso',
                affiliation_email_address: null,
                total_pending_invitations: 0,
                total_pending_suggestions: 0,
                created_at: 1,
                updated_at: 1,
                verification: null,
                ownership_verification: {
                  status: 'verified',
                  strategy: 'txt',
                  attempts: 1,
                  expires_at: null,
                  verified_at: 1,
                  txt_record_name: null,
                  txt_record_value: null,
                },
              },
            ],
            total_count: 2,
          },
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_taken/directory'), () =>
        HttpResponse.json({ errors: [{ code: 'resource_not_found', message: 'Not found' }] }, { status: 404 }),
      ),
    );

    await renderWithClerk(<OrganizationProfile />);
    const user = userEvent.setup();
    await user.click(await profileNav().findByRole('tab', { name: 'Access' }));
    await user.click(await screen.findByRole('tab', { name: 'Connections' }));
    await user.click(await screen.findByRole('button', { name: 'Add connection' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('combobox', { name: /^Domain/ }));

    expect(await screen.findByRole('option', { name: 'available.example' })).toBeVisible();
    expect(await screen.findByRole('option', { name: 'policy-verified.example' })).toBeVisible();
    expect(screen.queryByRole('option', { name: 'taken.example' })).toBeNull();
  });

  it('omits group_role_mapping_enabled when unchanged and sends full role keys when managing roles', async () => {
    serve({
      permissions: ['org:sys_domains:read', 'org:sys_entconns:manage', 'org:sys_memberships:manage'],
      selfServeConnections: true,
    });
    let updatedPatchBody: Record<string, string> | null = null;
    let replacedMappingsPayload: Array<{ directory_group_id: string; role: string }> | null = null;

    worker.use(
      http.get(fapiUrl('/v1/organizations/org_1/access_policies'), () =>
        HttpResponse.json({ response: { data: [], total_count: 0 } }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections'), () =>
        HttpResponse.json({
          response: [fapiEnterpriseConnection({ id: 'ent_1', name: 'Okta SSO', organization_id: acme.id })],
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/domains'), () =>
        HttpResponse.json({ response: { data: [], total_count: 0 } }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_1/directory'), () =>
        HttpResponse.json({
          response: {
            object: 'directory',
            id: 'dir_1',
            name: 'Okta Directory',
            enterprise_connection_id: 'ent_1',
            endpoint_url: 'https://example.com/scim',
            provider: 'okta',
            enabled: true,
            group_role_mapping_enabled: true,
            attribute_mapping: {},
            created_at: 1,
            updated_at: 1,
          },
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_1/directory/groups'), () =>
        HttpResponse.json({
          response: {
            data: [{ object: 'directory_group', id: 'grp_1', display_name: 'Leads', updated_at: 1 }],
            cursor: { starting_after: null, ending_before: null, has_next_page: false },
          },
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_1/directory/users'), () =>
        HttpResponse.json({
          response: {
            data: [
              {
                object: 'directory_user',
                id: 'du_1',
                identifier: 'alice@example.com',
                first_name: 'Alice',
                last_name: 'Lovelace',
              },
            ],
            total_count: 1,
          },
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_1/directory/group_role_mappings'), () =>
        HttpResponse.json({
          response: {
            data: [],
            total_count: 0,
            default_role: {
              object: 'role',
              id: 'role_member',
              name: 'Member',
              key: 'org:member',
              description: '',
              permissions: [],
              is_creator_eligible: false,
              created_at: 1,
              updated_at: 1,
            },
          },
        }),
      ),
      http.put(
        fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_1/directory/group_role_mappings'),
        async ({ request }) => {
          const form = await request.formData();
          replacedMappingsPayload = JSON.parse(formString(form.get('mappings')) || '[]');
          return HttpResponse.json({ response: { data: [], total_count: 0, default_role: null } });
        },
      ),
      http.post(
        fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_1/directory/group_role_mappings'),
        async ({ request }) => {
          if (new URL(request.url).searchParams.get('_method') === 'PUT') {
            const form = await request.formData();
            replacedMappingsPayload = JSON.parse(formString(form.get('mappings')) || '[]');
            return HttpResponse.json({ response: { data: [], total_count: 0, default_role: null } });
          }
          return HttpResponse.json({}, { status: 404 });
        },
      ),
      http.patch(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_1/directory'), async ({ request }) => {
        const form = await request.formData();
        updatedPatchBody = Object.fromEntries(Array.from(form.entries(), ([k, v]) => [k, formString(v)]));
        return HttpResponse.json({
          response: {
            object: 'directory',
            id: 'dir_1',
            name: 'Okta Directory',
            enterprise_connection_id: 'ent_1',
            endpoint_url: 'https://example.com/scim',
            provider: 'okta',
            enabled: false,
            group_role_mapping_enabled: true,
            attribute_mapping: {},
            created_at: 1,
            updated_at: 1,
          },
        });
      }),
      http.post(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_1/directory'), async ({ request }) => {
        if (new URL(request.url).searchParams.get('_method') === 'PATCH') {
          const form = await request.formData();
          updatedPatchBody = Object.fromEntries(Array.from(form.entries(), ([k, v]) => [k, formString(v)]));
          return HttpResponse.json({
            response: {
              object: 'directory',
              id: 'dir_1',
              name: 'Okta Directory',
              enterprise_connection_id: 'ent_1',
              endpoint_url: 'https://example.com/scim',
              provider: 'okta',
              enabled: false,
              group_role_mapping_enabled: true,
              attribute_mapping: {},
              created_at: 1,
              updated_at: 1,
            },
          });
        }
        return HttpResponse.json({}, { status: 404 });
      }),
    );

    await renderWithClerk(<OrganizationProfile />);
    const user = userEvent.setup();
    await user.click(await profileNav().findByRole('tab', { name: 'Access' }));
    await user.click(await screen.findByRole('tab', { name: 'Connections' }));
    const directory = await screen.findByRole('row', { name: /Okta Directory/ });
    await user.click(within(directory).getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage' }));

    await user.click(await screen.findByRole('button', { name: 'Refresh results' }));
    expect(await screen.findByRole('cell', { name: 'Leads' })).toBeVisible();
    expect(screen.getByText('Default role')).toBeVisible();
    await user.click(screen.getByRole('switch', { name: 'Directory Sync' }));
    await user.click(screen.getByRole('combobox', { name: /^Leads/ }));
    await user.click(await screen.findByRole('option', { name: 'Admin' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatedPatchBody).not.toBeNull());
    expect(updatedPatchBody).toMatchObject({ enabled: 'false' });
    expect('group_role_mapping_enabled' in updatedPatchBody!).toBe(false);
    expect(replacedMappingsPayload).toEqual([{ directory_group_id: 'grp_1', role: 'org:admin' }]);
  });

  it('surfaces Google sync error when credentials are missing and settles zero-change succeeded syncs', async () => {
    serve({
      permissions: ['org:sys_domains:read', 'org:sys_entconns:manage'],
      selfServeConnections: true,
    });
    let syncAttempt = 0;

    worker.use(
      http.get(fapiUrl('/v1/organizations/org_1/access_policies'), () =>
        HttpResponse.json({ response: { data: [], total_count: 0 } }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections'), () =>
        HttpResponse.json({
          response: [
            {
              ...fapiEnterpriseConnection({ id: 'ent_google', name: 'Google SSO', organization_id: acme.id }),
              provider: 'saml_google',
            },
          ],
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/domains'), () =>
        HttpResponse.json({ response: { data: [], total_count: 0 } }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_google/directory'), () =>
        HttpResponse.json({
          response: {
            object: 'directory',
            id: 'dir_google',
            name: 'Google Directory',
            enterprise_connection_id: 'ent_google',
            endpoint_url: '',
            provider: 'google',
            enabled: false,
            group_role_mapping_enabled: false,
            attribute_mapping: {},
            credentials_configured: syncAttempt > 0,
            created_at: 1,
            updated_at: 1,
          },
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_google/directory/sync_status'), () => {
        if (syncAttempt === 0) {
          return HttpResponse.json({
            response: {
              last_synced_at: null,
              last_sync_status: 'failed',
              last_sync_error: 'Domain-wide delegation is invalid.',
              last_sync_changed_user_count: null,
            },
          });
        }
        return HttpResponse.json({
          response: {
            last_synced_at: 2000,
            last_sync_status: 'succeeded',
            last_sync_error: null,
            last_sync_changed_user_count: 0,
          },
        });
      }),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_google/directory/groups'), () =>
        HttpResponse.json({
          response: {
            data: [],
            cursor: { starting_after: null, ending_before: null, has_next_page: false },
          },
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_google/directory/group_role_mappings'), () =>
        HttpResponse.json({
          response: { data: [], total_count: 0, default_role: null },
        }),
      ),
      http.get(fapiUrl('/v1/organizations/org_1/enterprise_connections/ent_google/directory/users'), () =>
        HttpResponse.json({
          response: { data: [], total_count: 0 },
        }),
      ),
    );

    await renderWithClerk(<OrganizationProfile />);
    const user = userEvent.setup();
    await user.click(await profileNav().findByRole('tab', { name: 'Access' }));
    await user.click(await screen.findByRole('tab', { name: 'Connections' }));
    const directory = await screen.findByRole('row', { name: /Google Directory/ });
    await user.click(within(directory).getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage' }));

    await user.click(await screen.findByRole('button', { name: 'Refresh results' }));
    expect(await screen.findByText('Domain-wide delegation is invalid.')).toBeVisible();

    syncAttempt = 1;
    await user.click(screen.getByRole('button', { name: 'Refresh results' }));
    expect(await screen.findByText('Test passed')).toBeVisible();
  });

  it('passes the API keys options to the API keys page', async () => {
    serve({ orgAPIKeysEnabled: true, permissions: ['org:sys_api_keys:read', 'org:sys_api_keys:manage'] });
    await renderWithClerk(<OrganizationProfile apiKeysProps={{ showDescription: true }} />);
    const user = userEvent.setup();

    await user.click(profileNav().getByRole('tab', { name: 'API Keys' }));
    await screen.findByText('API keys loaded');
    const dialog = await openDialog(user, screen.getByRole('button', { name: 'Create API key' }), {
      name: 'Add new API key',
    });
    expect(within(dialog).getByRole('textbox', { name: 'Description' })).toBeVisible();
  });

  it('starts on the first page again after it was unmounted', async () => {
    serve();
    const { rerender } = await renderWithClerk(<OrganizationProfile key='first' />);
    const user = userEvent.setup();

    await user.click(profileNav().getByRole('tab', { name: 'Members' }));
    rerender(<p>Elsewhere</p>);
    rerender(<OrganizationProfile key='second' />);

    expect(profileNav().getByRole('tab', { name: 'General' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 3, name: 'General' })).toBeVisible();
  });

  it('routes two profiles on one page independently when they have different bases', async () => {
    serve();
    await renderWithClerk(
      <>
        <OrganizationProfile path='/first' />
        <OrganizationProfile path='/second' />
      </>,
    );
    const user = userEvent.setup();
    const [first, second] = screen.getAllByRole('navigation', { name: 'Organization' }).map(nav => within(nav));

    await user.click(first.getByRole('tab', { name: 'Members' }));

    expect(first.getByRole('tab', { name: 'Members' })).toHaveAttribute('aria-selected', 'true');
    expect(second.getByRole('tab', { name: 'General' })).toHaveAttribute('aria-selected', 'true');
  });

  it('opens as a modal on the requested page, writing the segment legacy used', async () => {
    serve({ orgAPIKeysEnabled: true, permissions: ['org:sys_memberships:read', 'org:sys_api_keys:read'] });
    await renderWithClerk(
      <>
        <OpenProfile page='apiKeys' />
        <Entry base='/modal/organization' />
      </>,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Open profile' }));
    const dialog = await screen.findByRole('dialog');

    expect(await within(dialog).findByRole('tab', { name: 'API Keys' })).toHaveAttribute('aria-selected', 'true');
    expect(entry()).toEqual(['api-keys']);
  });

  it('switches pages from the navigation', async () => {
    serve({ orgAPIKeysEnabled: true, permissions: ['org:sys_memberships:read', 'org:sys_api_keys:read'] });
    await renderWithClerk(<OrganizationProfile />);
    const user = userEvent.setup();

    await user.click(profileNav().getByRole('tab', { name: 'Members' }));
    expect(profileNav().getByRole('tab', { name: 'Members' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 3, name: 'Members' })).toBeVisible();

    await user.click(profileNav().getByRole('tab', { name: 'API Keys' }));
    expect(screen.getByRole('heading', { level: 3, name: 'API Keys' })).toBeVisible();
  });

  it('adds custom pages in the requested order and opens on the first', async () => {
    serve();
    await renderWithClerk(
      <OrganizationProfile
        customPages={[{ path: 'usage', label: 'Usage', content: <p>Usage this month</p> }]}
        pageOrder={['usage', 'general']}
      />,
    );
    expect(tabNames()).toEqual(['Usage', 'General', 'Members']);
    expect(profileNav().getByRole('tab', { name: 'Usage' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Usage this month')).toBeVisible();
  });

  it('sends the user to afterLeaveOrganizationUrl after leaving from the general page', async () => {
    const fapi = serve();
    const { navigate } = await renderWithClerk(<OrganizationProfile afterLeaveOrganizationUrl='/organizations' />);
    const user = userEvent.setup();
    const dialog = await openDialog(user, await screen.findByRole('button', { name: 'Leave organization' }), {
      role: 'alertdialog',
    });

    await user.type(within(dialog).getByRole('textbox'), 'Acme');
    await user.click(within(dialog).getByRole('button', { name: 'Leave organization' }));

    await waitFor(() => expect(fapi.memberships).toHaveLength(0));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/organizations'));
  });

  it('keeps the shown page after the open one leaves the navigation', async () => {
    const globex = fapiOrganization({ id: 'org_2', name: 'Globex', slug: 'globex' });
    const memberships = [
      fapiMembership(acme, { permissions: ['org:sys_memberships:read'] }),
      fapiMembership(globex, { permissions: [] }),
    ];
    const user = fapiUser({ id: 'user_1', organization_memberships: memberships });
    serveFapi({
      environment: fapiEnvironment(),
      client: fapiClient([fapiSession({ id: 'sess_1', user, last_active_organization_id: acme.id })]),
      memberships,
    });
    const { clerk } = await renderWithClerk(<OrganizationProfile />);
    await userEvent.setup().click(profileNav().getByRole('tab', { name: 'Members' }));

    await act(() => clerk.setActive({ organization: globex.id }));
    await waitFor(() => expect(tabNames()).toEqual(['General']));
    await act(() => clerk.setActive({ organization: acme.id }));
    await waitFor(() => expect(tabNames()).toEqual(['General', 'Members']));

    expect(profileNav().getByRole('tab', { name: 'General' })).toHaveAttribute('aria-selected', 'true');
  });
});
