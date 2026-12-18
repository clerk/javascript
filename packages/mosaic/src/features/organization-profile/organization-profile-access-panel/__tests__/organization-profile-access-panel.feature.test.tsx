import type {
  EnterpriseConnectionJSON,
  OrganizationAccessPolicyJSON,
  OrganizationDomainJSON,
  RoleJSON,
} from '@clerk/shared/types';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { fapiUrl, serveFapi, worker } from '../../../../__tests__/feature/fake-fapi';
import type { FakeDirectorySyncRecord } from '../../../../__tests__/feature/fake-fapi/organization-access';
import {
  fapiAccessPolicy,
  fapiClient,
  fapiEnterpriseConnection,
  fapiEnvironment,
  fapiMembership,
  fapiOrganization,
  fapiSession,
  fapiUser,
} from '../../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { OrganizationProfileAccessPanel } from '../organization-profile-access-panel';

const DOMAINS_READ = 'org:sys_domains:read';
const DOMAINS_MANAGE = 'org:sys_domains:manage';
const MEMBERSHIPS_MANAGE = 'org:sys_memberships:manage';
const CONNECTIONS_MANAGE = 'org:sys_entconns:manage';

const acme = fapiOrganization({ id: 'org_1', name: 'Acme' });

const oktaConnection = fapiEnterpriseConnection({
  object: 'sso_connection',
  id: 'ent_okta_1',
  name: 'Okta Workforce',
  provider: 'saml_okta',
  active: true,
  organization_id: acme.id,
});

const entraConnection = fapiEnterpriseConnection({
  object: 'sso_connection',
  id: 'ent_entra_1',
  name: 'Microsoft Entra ID',
  provider: 'saml_microsoft',
  active: false,
  organization_id: acme.id,
});

function fakeDirectoryRecord(
  overrides: Partial<FakeDirectorySyncRecord['directory']> & { id: string; name: string },
  extra: Omit<FakeDirectorySyncRecord, 'directory'> = {},
): FakeDirectorySyncRecord {
  const now = Date.now();
  return {
    directory: {
      object: 'directory',
      organization_id: acme.id,
      sso_connection_id: null,
      endpoint_url: `https://scim.clerk.example.com/v2/${overrides.id}`,
      provider: 'okta',
      enabled: true,
      paused: false,
      group_role_mapping_enabled: false,
      attribute_mapping: {},
      credentials_configured: null,
      api_key: null,
      created_at: now,
      updated_at: now,
      ...overrides,
    },
    ...extra,
  };
}

function serve({
  permissions = [DOMAINS_READ, DOMAINS_MANAGE, MEMBERSHIPS_MANAGE, CONNECTIONS_MANAGE],
  accessPolicies = [],
  organizationDomains = [],
  enterpriseConnections = [oktaConnection, entraConnection],
  directories = {},
  roles = [],
  selfServeSso = true,
  selfServeDirectorySync = true,
}: {
  permissions?: string[];
  accessPolicies?: OrganizationAccessPolicyJSON[];
  organizationDomains?: OrganizationDomainJSON[];
  enterpriseConnections?: EnterpriseConnectionJSON[];
  directories?: Record<string, FakeDirectorySyncRecord>;
  roles?: RoleJSON[];
  selfServeSso?: boolean;
  selfServeDirectorySync?: boolean;
} = {}) {
  const own = fapiMembership(
    {
      ...acme,
      self_serve_sso_enabled: selfServeSso,
      self_serve_directory_sync_enabled: selfServeDirectorySync,
    },
    {
      permissions,
      role: 'org:admin',
      role_name: 'Admin',
      public_user_data: {
        user_id: 'user_1',
        first_name: 'Alice',
        last_name: null,
        identifier: 'alice@acme.com',
        image_url: '',
        has_image: false,
      },
    },
  );
  const alice = fapiUser({ id: 'user_1', first_name: 'Alice', organization_memberships: [own] });
  const environment = fapiEnvironment();
  environment.organization_settings.domains = {
    enabled: true,
    enrollment_modes: ['manual_invitation', 'automatic_invitation', 'automatic_suggestion'],
    default_role: null,
  };
  environment.user_settings.enterprise_sso = {
    enabled: true,
    self_serve_sso: selfServeSso || selfServeDirectorySync,
    self_serve_directory_sync: selfServeDirectorySync,
  };

  return serveFapi({
    environment,
    client: fapiClient([fapiSession({ id: 'sess_1', user: alice, last_active_organization_id: acme.id })]),
    memberships: [own],
    roles,
    accessPolicies,
    organizationDomains,
    enterpriseConnections,
    directories,
  });
}

describe('OrganizationProfileAccessPanel', () => {
  it('fetches active and draft policies separately with status filters and paginates each table independently', async () => {
    const activePolicies: OrganizationAccessPolicyJSON[] = Array.from({ length: 11 }, (_, index) =>
      fapiAccessPolicy({
        id: `policy_active_${index + 1}`,
        organization_id: acme.id,
        domains: [{ name: `active-${index + 1}.acme.com`, affiliation_verified: true, ownership_verified: true }],
        enrollment_mode: 'invite_automatically',
        status: null,
      }),
    );
    const defaultPolicy = fapiAccessPolicy({
      id: 'policy_default',
      organization_id: acme.id,
      default: true,
      enrollment_mode: 'invitation_only',
      status: null,
    });
    const draftPolicies: OrganizationAccessPolicyJSON[] = Array.from({ length: 11 }, (_, index) =>
      fapiAccessPolicy({
        id: `policy_draft_${index + 1}`,
        organization_id: acme.id,
        domains: [{ name: `draft-${index + 1}.acme.com`, affiliation_verified: false, ownership_verified: false }],
        enrollment_mode: 'sso',
        status: 'draft',
        authentication: {
          connections: [{ id: oktaConnection.id, name: oktaConnection.name, active: true }],
          directories: [],
          provisioning: 'jit',
          connection_required: true,
          fallback: null,
        },
      }),
    );

    serve({ accessPolicies: [...activePolicies, defaultPolicy, ...draftPolicies] });

    const seenQueries: string[] = [];
    worker.use(
      http.get(fapiUrl('/v1/organizations/:organizationId/access_policies'), ({ request }) => {
        const url = new URL(request.url);
        seenQueries.push(
          `${url.searchParams.get('status')}:${url.searchParams.get('offset')}:${url.searchParams.get('limit')}`,
        );
        return undefined;
      }),
    );

    const user = userEvent.setup();
    await renderWithClerk(<OrganizationProfileAccessPanel />);

    await screen.findByText('active-1.acme.com');
    await screen.findByText('draft-1.acme.com');
    const activeTable = screen.getByRole('table', { name: 'Access policies' });
    const draftTable = screen.getByRole('table', { name: 'Inactive' });

    expect(within(activeTable).getByText('active-1.acme.com')).toBeInTheDocument();
    expect(within(activeTable).queryByText('active-11.acme.com')).toBeNull();
    expect(within(draftTable).getByText('draft-1.acme.com')).toBeInTheDocument();
    expect(within(draftTable).queryByText('draft-11.acme.com')).toBeNull();

    expect(seenQueries).toContain('active:0:10');
    expect(seenQueries).toContain('draft:0:10');

    await user.click(screen.getByRole('button', { name: 'Next active policies page' }));

    expect(await within(activeTable).findByText('active-11.acme.com')).toBeInTheDocument();
    expect(within(activeTable).getByText('Everyone else')).toBeInTheDocument();
    expect(within(draftTable).getByText('draft-1.acme.com')).toBeInTheDocument();
    expect(seenQueries).toContain('active:10:10');

    await user.click(screen.getByRole('button', { name: 'Next inactive policies page' }));

    expect(await within(draftTable).findByText('draft-11.acme.com')).toBeInTheDocument();
    expect(within(activeTable).getByText('active-11.acme.com')).toBeInTheDocument();
    expect(seenQueries).toContain('draft:10:10');
  });

  it('loads SSO connections and directories into separate tables and paginates each independently', async () => {
    const extraSsoConnections: EnterpriseConnectionJSON[] = Array.from({ length: 11 }, (_, index) =>
      fapiEnterpriseConnection({
        object: 'sso_connection',
        id: `ent_sso_${index + 1}`,
        name: `SSO Connection ${index + 1}`,
        provider: index % 2 === 0 ? 'saml_okta' : 'saml_microsoft',
        active: index % 2 === 0,
        organization_id: acme.id,
      }),
    );
    const extraDirectories: Record<string, FakeDirectorySyncRecord> = Object.fromEntries(
      Array.from({ length: 11 }, (_, index) => {
        const id = `dir_sync_${index + 1}`;
        return [
          id,
          fakeDirectoryRecord({
            id,
            name: `Directory ${index + 1}`,
            provider: index % 2 === 0 ? 'okta' : 'entra',
            enabled: true,
            paused: index === 1,
          }),
        ];
      }),
    );

    serve({
      accessPolicies: [
        fapiAccessPolicy({
          id: 'policy_default',
          organization_id: acme.id,
          default: true,
          enrollment_mode: 'invitation_only',
        }),
      ],
      enterpriseConnections: extraSsoConnections,
      directories: extraDirectories,
    });

    const seenQueries: string[] = [];
    worker.use(
      http.get(fapiUrl('/v1/organizations/:organizationId/sso_connections'), ({ request }) => {
        const url = new URL(request.url);
        seenQueries.push(`sso:${url.searchParams.get('offset')}:${url.searchParams.get('limit')}`);
        return undefined;
      }),
      http.get(fapiUrl('/v1/organizations/:organizationId/directories'), ({ request }) => {
        const url = new URL(request.url);
        seenQueries.push(`dir:${url.searchParams.get('offset')}:${url.searchParams.get('limit')}`);
        return undefined;
      }),
    );

    const user = userEvent.setup();
    await renderWithClerk(<OrganizationProfileAccessPanel />);

    await screen.findByText('Everyone');
    await user.click(screen.getByRole('tab', { name: 'Connections' }));

    const ssoTable = screen.getByRole('table', { name: 'SSO' });
    const directoryTable = screen.getByRole('table', { name: 'Directory Sync' });

    expect(await within(ssoTable).findByText('SSO Connection 1')).toBeInTheDocument();
    expect(within(ssoTable).queryByText('SSO Connection 11')).toBeNull();
    expect(within(ssoTable).getAllByText('Active').length).toBeGreaterThan(0);
    expect(within(ssoTable).getAllByText('Inactive').length).toBeGreaterThan(0);

    expect(await within(directoryTable).findByText('Directory 1')).toBeInTheDocument();
    expect(within(directoryTable).queryByText('Directory 11')).toBeNull();
    expect(within(directoryTable).getByText('Paused')).toBeInTheDocument();

    expect(seenQueries).toContain('sso:0:10');
    expect(seenQueries).toContain('dir:0:10');

    await user.click(screen.getByRole('button', { name: 'Next SSO connections page' }));
    expect(await within(ssoTable).findByText('SSO Connection 11')).toBeInTheDocument();
    expect(within(directoryTable).getByText('Directory 1')).toBeInTheDocument();
    expect(seenQueries).toContain('sso:10:10');

    await user.click(screen.getByRole('button', { name: 'Next Directory Sync connections page' }));
    expect(await within(directoryTable).findByText('Directory 11')).toBeInTheDocument();
    expect(within(ssoTable).getByText('SSO Connection 11')).toBeInTheDocument();
    expect(seenQueries).toContain('dir:10:10');
  });

  it('hides the panel when the user lacks policy and connection permissions', async () => {
    serve({ permissions: [], selfServeSso: false, selfServeDirectorySync: false });

    await renderWithClerk(<OrganizationProfileAccessPanel />);

    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Access' })).toBeNull());
  });

  it('shows a permission empty state on the Policies tab when the user can manage connections but lacks org:sys_domains:read', async () => {
    serve({ permissions: [CONNECTIONS_MANAGE], selfServeSso: true, selfServeDirectorySync: true });

    let fetchedPolicies = false;
    worker.use(
      http.get(fapiUrl('/v1/organizations/:organizationId/access_policies'), () => {
        fetchedPolicies = true;
        return undefined;
      }),
    );

    const user = userEvent.setup();
    await renderWithClerk(<OrganizationProfileAccessPanel />);

    expect(await screen.findByText('Access policies unavailable')).toBeInTheDocument();
    expect(
      screen.getByText('You do not have permission to view access policies for this organization.'),
    ).toBeInTheDocument();
    expect(fetchedPolicies).toBe(false);

    await user.click(screen.getByRole('tab', { name: 'Connections' }));
    expect(await screen.findByText('Okta Workforce')).toBeInTheDocument();
  });

  it('isolates errors to the failing policy table and recovers on retry', { timeout: 20_000 }, async () => {
    const activePolicy = fapiAccessPolicy({
      id: 'policy_acme',
      organization_id: acme.id,
      domains: [{ name: 'acme.com', affiliation_verified: true, ownership_verified: true }],
      enrollment_mode: 'invite_automatically',
    });
    const draftPolicy = fapiAccessPolicy({
      id: 'policy_draft',
      organization_id: acme.id,
      domains: [{ name: 'staging.acme.com', affiliation_verified: false, ownership_verified: false }],
      enrollment_mode: 'sso',
      status: 'draft',
    });

    serve({ accessPolicies: [activePolicy, draftPolicy] });

    let failDraft = true;
    worker.use(
      http.get(fapiUrl('/v1/organizations/:organizationId/access_policies'), ({ request }) => {
        if (failDraft && new URL(request.url).searchParams.get('status') === 'draft') {
          return HttpResponse.json({ errors: [{ code: 'internal_error', message: 'Boom' }] }, { status: 500 });
        }
        return undefined;
      }),
    );

    const user = userEvent.setup();
    await renderWithClerk(<OrganizationProfileAccessPanel />);

    await screen.findByText('acme.com');
    const activeTable = screen.getByRole('table', { name: 'Access policies' });
    expect(within(activeTable).getByText('acme.com')).toBeInTheDocument();
    expect(
      await screen.findByText('Could not load access policies.', undefined, { timeout: 15_000 }),
    ).toBeInTheDocument();

    failDraft = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('staging.acme.com')).toBeInTheDocument();
    const draftTable = screen.getByRole('table', { name: 'Inactive' });
    expect(within(draftTable).getByText('staging.acme.com')).toBeInTheDocument();
  });

  it('creates, tests, and enables an SSO connection through the Add SSO modal', async () => {
    const state = serve({
      enterpriseConnections: [],
    });

    const user = userEvent.setup();
    await renderWithClerk(<OrganizationProfileAccessPanel />);

    await user.click(await screen.findByRole('tab', { name: 'Connections' }));
    const addSsoButton = await screen.findByRole('button', { name: 'Add SSO connection' });
    await waitFor(() => expect(addSsoButton).toBeEnabled());
    await user.click(addSsoButton);

    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await within(dialog).findByText('Create the SAML app')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.type(within(dialog).getByLabelText('Metadata URL'), 'https://idp.acme.com/metadata.xml');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));

    expect(await within(dialog).findByText('Test your connection')).toBeInTheDocument();

    const createdId = state.enterpriseConnections[0]?.id ?? '';
    state.enterpriseTestRuns[createdId] = [
      {
        object: 'enterprise_connection_test_run',
        id: 'testrun_1',
        status: 'success',
        connection_type: 'saml',
        parsed_user_info: {
          email_address: 'alice@acme.com',
          first_name: 'Alice',
          last_name: 'Admin',
        },
        logs: [],
        created_at: Date.now(),
      },
    ];

    await user.click(within(dialog).getByRole('button', { name: 'Refresh results' }));
    await within(dialog).findByText('Passed');
    const dataTable = within(dialog).getByRole('table', { name: 'Data received' });
    expect(within(dataTable).getByText('alice@acme.com')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await within(dialog).findByText('SSO connection saved')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const ssoTable = screen.getByRole('table', { name: 'SSO' });
    expect(await within(ssoTable).findByText('Okta workforce')).toBeInTheDocument();
    expect(within(ssoTable).getByText('Active')).toBeInTheDocument();
  });

  it('creates, tests, and enables a Directory Sync connection through the Add Directory Sync modal without an SSO connection', async () => {
    const state = serve({
      enterpriseConnections: [],
      roles: [
        {
          object: 'role',
          id: 'role_admin',
          key: 'org:admin',
          name: 'Admin',
          description: 'Admin role',
          permissions: [],
          created_at: Date.now(),
          updated_at: Date.now(),
        },
        {
          object: 'role',
          id: 'role_member',
          key: 'org:member',
          name: 'Member',
          description: 'Member role',
          permissions: [],
          created_at: Date.now(),
          updated_at: Date.now(),
        },
      ],
    });

    const user = userEvent.setup();
    await renderWithClerk(<OrganizationProfileAccessPanel />);

    await user.click(await screen.findByRole('tab', { name: 'Connections' }));
    const addDirectoryButton = await screen.findByRole('button', { name: 'Add Directory Sync' });
    await waitFor(() => expect(addDirectoryButton).toBeEnabled());
    await user.click(addDirectoryButton);

    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Generate token' }));
    expect(await within(dialog).findByDisplayValue('scim_token_1')).toBeInTheDocument();

    const createdDirectoryId = Object.keys(state.directories)[0];
    const record = createdDirectoryId ? state.directories[createdDirectoryId] : undefined;
    if (record) {
      record.users = [
        {
          object: 'directory_user',
          id: 'dusr_1',
          user_id: 'user_2',
          first_name: 'Grace',
          last_name: 'Hopper',
          identifier: 'grace@acme.com',
          image_url: '',
          has_image: false,
          active: true,
          provisioned_at: Date.now(),
          updated_at: Date.now(),
        },
      ];
      record.groups = [
        {
          object: 'directory_group',
          id: 'dgrp_1',
          display_name: 'Engineering',
          updated_at: Date.now(),
        },
      ];
    }

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Refresh results' }));
    expect(await within(dialog).findByText('grace@acme.com')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Role mapping')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Directory Sync saved')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const directoryTable = screen.getByRole('table', { name: 'Directory Sync' });
    expect(await within(directoryTable).findByText('Okta workforce')).toBeInTheDocument();
    expect(within(directoryTable).getByText('Active')).toBeInTheDocument();
  });

  it('updates and deletes an existing SSO connection from Manage SSO connection', async () => {
    const editableOkta = fapiEnterpriseConnection({
      id: 'ent_okta_edit',
      name: 'Okta Workforce',
      provider: 'saml_okta',
      active: true,
      domains: ['acme.com'],
      organization_id: acme.id,
      saml_connection: {
        id: 'saml_ent_okta_edit',
        name: 'Okta Workforce',
        active: true,
        idp_entity_id: '',
        idp_sso_url: '',
        idp_certificate: '',
        idp_certificate_issued_at: 0,
        idp_certificate_expires_at: 0,
        idp_metadata_url: 'https://idp.acme.com/metadata.xml',
        idp_metadata: '',
        acs_url: 'https://clerk.example.com/v1/saml/acs/ent_okta_edit',
        sp_entity_id: 'https://clerk.example.com/v1/saml/metadata/ent_okta_edit',
        sp_metadata_url: 'https://clerk.example.com/v1/saml/metadata/ent_okta_edit',
        allow_subdomains: false,
        allow_idp_initiated: false,
        force_authn: false,
      },
    });
    serve({ enterpriseConnections: [editableOkta] });

    const user = userEvent.setup();
    await renderWithClerk(<OrganizationProfileAccessPanel />);

    await user.click(await screen.findByRole('tab', { name: 'Connections' }));
    await user.click(await screen.findByRole('button', { name: 'Manage Okta Workforce' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage' }));

    expect(await screen.findByRole('heading', { name: 'Manage SSO connection' })).toBeInTheDocument();
    const nameInput = screen.getByLabelText('Name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Okta Updated');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
    await user.click(screen.getByRole('button', { name: 'Back to Connections' }));
    expect(await screen.findByText('Okta Updated')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Manage Okta Updated' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage' }));
    await user.click(await screen.findByRole('button', { name: 'Delete connection' }));
    const confirmDialog = screen.getByRole('alertdialog');
    await user.click(within(confirmDialog).getByRole('button', { name: 'Delete connection' }));

    expect(await screen.findByText('No SSO connections')).toBeInTheDocument();
  });

  it('loads, rotates the token, and saves role mappings from Manage Directory Sync', async () => {
    const now = Date.now();
    serve({
      enterpriseConnections: [oktaConnection],
      roles: [
        {
          object: 'role',
          id: 'role_admin',
          key: 'org:admin',
          name: 'Admin',
          description: 'Admin role',
          permissions: [],
          created_at: now,
          updated_at: now,
        },
        {
          object: 'role',
          id: 'role_member',
          key: 'org:member',
          name: 'Member',
          description: 'Member role',
          permissions: [],
          created_at: now,
          updated_at: now,
        },
      ],
      directories: {
        dir_scim_1: fakeDirectoryRecord(
          {
            id: 'dir_scim_1',
            name: 'Engineering directory',
            endpoint_url: 'https://scim.clerk.example.com/v2/dir_scim_1',
          },
          {
            groups: [{ object: 'directory_group', id: 'dgrp_1', display_name: 'Engineering', updated_at: now }],
            users: [
              {
                object: 'directory_user',
                id: 'dusr_1',
                user_id: 'user_2',
                first_name: 'Grace',
                last_name: 'Hopper',
                identifier: 'grace@acme.com',
                image_url: '',
                has_image: false,
                active: true,
                provisioned_at: now,
                updated_at: now,
              },
            ],
          },
        ),
      },
    });

    const user = userEvent.setup();
    await renderWithClerk(<OrganizationProfileAccessPanel />);

    await user.click(await screen.findByRole('tab', { name: 'Connections' }));
    await screen.findByText('Okta Workforce');
    await user.click(await screen.findByRole('button', { name: 'Manage Engineering directory' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage' }));

    expect(await screen.findByDisplayValue('https://scim.clerk.example.com/v2/dir_scim_1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Generate new token' }));
    expect(await screen.findByDisplayValue('scim_rotated_1')).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Sync roles' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
  });

  it('creates an email policy, verifies association, and updates enrollment mode', async () => {
    serve();

    const user = userEvent.setup();
    await renderWithClerk(<OrganizationProfileAccessPanel />);

    const addPolicyButton = await screen.findByRole('button', { name: 'Add policy' });
    await waitFor(() => expect(addPolicyButton).toBeEnabled());
    await user.click(addPolicyButton);
    expect(await screen.findByRole('heading', { name: 'Add policy' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add' }));
    const addDialog = await screen.findByRole('dialog');
    await user.type(within(addDialog).getByLabelText('Domain'), 'subsidiary.com');
    await user.click(within(addDialog).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('radio', { name: 'Request access' }));
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByRole('button', { name: 'Add policy' })).toBeInTheDocument();
    const inactiveTable = await screen.findByRole('table', { name: 'Inactive' });
    expect(await within(inactiveTable).findByText('subsidiary.com')).toBeInTheDocument();

    await user.click(within(inactiveTable).getByRole('button', { name: 'Manage subsidiary.com' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage' }));
    expect(await screen.findByRole('heading', { name: 'Manage policy' })).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Inactive' }));
    expect(
      screen.getByText('Verify domain association for all domains before activating this policy.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Verify' }));
    const verifyDialog = await screen.findByRole('dialog');
    await user.type(within(verifyDialog).getByLabelText('Email address'), 'admin@subsidiary.com');
    await user.click(within(verifyDialog).getByRole('button', { name: 'Send code' }));

    const otpInput = await within(verifyDialog).findByRole('textbox', { name: 'Verification code' });
    await user.type(otpInput, '111111');
    await user.click(within(verifyDialog).getByRole('button', { name: 'Verify' }));
    expect(await within(verifyDialog).findByText(/incorrect/i)).toBeInTheDocument();

    await user.clear(otpInput);
    await user.type(otpInput, '424242');
    await user.click(within(verifyDialog).getByRole('button', { name: 'Verify' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(await screen.findByText('Association verified')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Invite automatically' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());

    await user.click(screen.getByRole('button', { name: 'Back to Access' }));
    const activeTable = await screen.findByRole('table', { name: 'Access policies' });
    expect(await within(activeTable).findByText('subsidiary.com')).toBeInTheDocument();
  });

  it('verifies domain ownership, creates a draft SSO policy with directory sync, and activates it', async () => {
    serve({
      enterpriseConnections: [oktaConnection],
      directories: {
        dir_scim_1: fakeDirectoryRecord({
          id: 'dir_scim_1',
          name: 'Engineering directory',
        }),
      },
    });

    const user = userEvent.setup();
    await renderWithClerk(<OrganizationProfileAccessPanel />);

    const addPolicyButton = await screen.findByRole('button', { name: 'Add policy' });
    await waitFor(() => expect(addPolicyButton).toBeEnabled());
    await user.click(addPolicyButton);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    const addDialog = await screen.findByRole('dialog');
    await user.type(within(addDialog).getByLabelText('Domain'), 'sso-domain.com');
    await user.click(within(addDialog).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('radio', { name: 'Single sign-on (SSO)' }));
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    const ownershipDialog = await screen.findByRole('dialog');
    expect(await within(ownershipDialog).findByDisplayValue('_clerk-ownership.sso-domain.com')).toBeInTheDocument();
    await user.click(within(ownershipDialog).getByRole('button', { name: 'Verify' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('Ownership verified')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: /Connections/ }));
    await user.click(await screen.findByRole('option', { name: 'Okta Workforce' }));

    await user.click(screen.getByRole('radio', { name: 'Sync from directory' }));
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByRole('button', { name: 'Add policy' })).toBeInTheDocument();
    const inactiveTable = await screen.findByRole('table', { name: 'Inactive' });
    expect(await within(inactiveTable).findByText('sso-domain.com')).toBeInTheDocument();

    await user.click(within(inactiveTable).getByRole('button', { name: 'Manage sso-domain.com' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage' }));
    expect(await screen.findByRole('heading', { name: 'Manage policy' })).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Inactive' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());

    await user.click(screen.getByRole('button', { name: 'Back to Access' }));
    const activeTable = await screen.findByRole('table', { name: 'Access policies' });
    expect(await within(activeTable).findByText('sso-domain.com')).toBeInTheDocument();
  });
});
