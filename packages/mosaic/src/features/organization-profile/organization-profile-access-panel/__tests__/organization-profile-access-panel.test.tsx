import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { MosaicProvider } from '../../../../mosaic-provider';
import { AccessPanelContent } from '../organization-profile-access-panel';
import type {
  AccessConnection,
  AccessDirectoryConnection,
  AccessPolicy,
  ConnectionTestRun,
} from '../organization-profile-access-panel.types';

const defaultPolicy: AccessPolicy = {
  id: 'policy_default',
  isDefault: true,
  domains: [],
  enrollmentMode: 'invitation_only',
  status: null,
  authentication: null,
  canEdit: false,
};

describe('OrganizationProfileAccessPanelView', () => {
  it('renders blended connections, the Add dropdown menu, and row action menus', async () => {
    const user = userEvent.setup();
    const onAddPolicy = vi.fn();
    const onManagePolicy = vi.fn();
    const onAddSsoConnection = vi.fn();
    const onManageSsoConnection = vi.fn();
    const onAddDirectoryConnection = vi.fn();
    const onManageDirectoryConnection = vi.fn();

    const acmePolicy: AccessPolicy = {
      id: 'policy_acme',
      isDefault: false,
      domains: [{ name: 'acme.com', affiliationVerified: true, ownershipVerified: true }],
      enrollmentMode: 'sso',
      status: 'active',
      authentication: {
        connections: [{ id: 'ent_okta_1', name: 'Okta Workforce', active: true }],
        directories: [{ id: 'dir_scim_1', name: 'Engineering directory' }],
        provisioning: 'directory',
        connectionRequired: true,
        fallback: 'blocked',
      },
      canEdit: true,
    };

    const engineeringDirectory: AccessDirectoryConnection = {
      kind: 'directory',
      id: 'dir_scim_1',
      enterpriseConnectionId: 'ent_okta_1',
      name: 'Engineering directory',
      provider: 'okta',
      enabled: true,
      paused: false,
      canManage: true,
    };

    const pausedDirectory: AccessDirectoryConnection = {
      kind: 'directory',
      id: 'dir_google_1',
      enterpriseConnectionId: 'ent_google_1',
      name: 'Google Workspace directory',
      provider: 'google',
      enabled: true,
      paused: true,
      canManage: true,
    };

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: {
              items: [acmePolicy, defaultPolicy],
              page: 1,
              pageSize: 10,
              totalCount: 2,
            },
            draftPolicies: {
              items: [],
              page: 1,
              pageSize: 10,
              totalCount: 0,
            },
            connections: {
              items: [
                {
                  kind: 'sso',
                  id: 'ent_okta_1',
                  name: 'Okta Workforce',
                  provider: 'saml_okta',
                  active: true,
                  logoPublicUrl: null,
                  canManage: true,
                },
                engineeringDirectory,
                {
                  kind: 'sso',
                  id: 'ent_entra_1',
                  name: 'Microsoft Entra ID',
                  provider: 'saml_microsoft',
                  active: false,
                  logoPublicUrl: null,
                  canManage: true,
                },
                pausedDirectory,
              ],
            },
            onAddPolicy,
            onManagePolicy,
            onAddSsoConnection,
            onManageSsoConnection,
            onAddDirectoryConnection,
            onManageDirectoryConnection,
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    expect(onAddPolicy).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Manage acme.com' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage' }));
    expect(onManagePolicy).toHaveBeenCalledWith(acmePolicy);

    await user.click(screen.getByRole('tab', { name: 'Connections' }));

    const connectionsTable = screen.getByRole('table', { name: 'Connections' });
    expect(within(connectionsTable).getByText('Okta Workforce')).toBeInTheDocument();
    expect(within(connectionsTable).getByText('Engineering directory')).toBeInTheDocument();
    expect(within(connectionsTable).getByText('Microsoft Entra ID')).toBeInTheDocument();
    expect(within(connectionsTable).getByText('Google Workspace directory')).toBeInTheDocument();
    expect(within(connectionsTable).getAllByText('SSO')).toHaveLength(2);
    expect(within(connectionsTable).getAllByText('Directory Sync')).toHaveLength(2);
    expect(within(connectionsTable).getByText('Paused')).toBeInTheDocument();
    expect(within(connectionsTable).getByText('Inactive')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Manage Okta Workforce' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage' }));
    expect(onManageSsoConnection).toHaveBeenCalledWith('ent_okta_1');

    await user.click(screen.getByRole('button', { name: 'Manage Engineering directory' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage' }));
    expect(onManageDirectoryConnection).toHaveBeenCalledWith(engineeringDirectory);

    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('menuitem', { name: 'Add SSO connection' }));
    expect(onAddSsoConnection).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('menuitem', { name: 'Add Directory Sync' }));
    expect(onAddDirectoryConnection).toHaveBeenCalledTimes(1);
  });

  it('renders empty states and hides Add controls when callbacks are omitted', async () => {
    const user = userEvent.setup();
    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: {
              items: [defaultPolicy],
              page: 1,
              pageSize: 10,
              totalCount: 1,
            },
            draftPolicies: {
              items: [],
              page: 1,
              pageSize: 10,
              totalCount: 0,
            },
            connections: { items: [] },
          }}
        />
      </MosaicProvider>,
    );

    expect(screen.getByText('Everyone')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Inactive' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add policy' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Connections' }));
    expect(screen.getByText('No connections')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
  });

  it('shows Inactive when a directory is disabled even if paused, and renders a permission empty state when canReadPolicies is false', async () => {
    const user = userEvent.setup();
    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            canReadPolicies: false,
            activePolicies: {
              items: [defaultPolicy],
              page: 1,
              pageSize: 10,
              totalCount: 1,
            },
            draftPolicies: {
              items: [],
              page: 1,
              pageSize: 10,
              totalCount: 0,
            },
            connections: {
              items: [
                {
                  kind: 'directory',
                  id: 'dir_disabled_paused',
                  enterpriseConnectionId: 'ent_okta_1',
                  name: 'Disabled paused directory',
                  provider: 'okta',
                  enabled: false,
                  paused: true,
                },
              ],
            },
            onAddPolicy: vi.fn(),
          }}
        />
      </MosaicProvider>,
    );

    expect(screen.getByText('Access policies unavailable')).toBeInTheDocument();
    expect(
      screen.getByText('You do not have permission to view access policies for this organization.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add policy' })).not.toBeInTheDocument();
    expect(screen.queryByText('Everyone')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Connections' }));
    const connectionsTable = screen.getByRole('table', { name: 'Connections' });
    expect(within(connectionsTable).getByText('Disabled paused directory')).toBeInTheDocument();
    expect(within(connectionsTable).getByText('Inactive')).toBeInTheDocument();
    expect(within(connectionsTable).queryByText('Paused')).not.toBeInTheDocument();
  });

  it('runs the Add SSO connection modal flow including the redesigned test results screen', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue({
      id: 'ent_new_1',
      provider: 'saml_okta',
      name: 'Okta workforce',
      domains: ['acme.com'],
      acsUrl: 'https://clerk.example.com/v1/saml/acs/ent_new_1',
      spEntityId: 'https://clerk.example.com/v1/saml/metadata/ent_new_1',
    });
    const onSaveMetadata = vi.fn().mockResolvedValue({
      id: 'ent_new_1',
      provider: 'saml_okta',
      name: 'Okta workforce',
      domains: ['acme.com'],
      acsUrl: 'https://clerk.example.com/v1/saml/acs/ent_new_1',
      spEntityId: 'https://clerk.example.com/v1/saml/metadata/ent_new_1',
    });
    const onStartTest = vi.fn().mockResolvedValue('https://clerk.example.com/v1/enterprise_connections/ent_new_1/test');
    const onGetTestRuns = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'run_fail',
          status: 'failed',
          createdAt: Date.UTC(2026, 2, 16, 17, 4),
          errorTitle: 'Missing required email attribute',
          errorMessage: 'The SAML assertion did not include a mail attribute.',
          firstName: 'Ada',
          lastName: 'Lovelace',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'run_pass',
          status: 'success',
          createdAt: Date.UTC(2026, 2, 16, 17, 6),
          email: 'ada@acme.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
        },
        {
          id: 'run_fail',
          status: 'failed',
          createdAt: Date.UTC(2026, 2, 16, 17, 4),
          errorTitle: 'Missing required email attribute',
          errorMessage: 'The SAML assertion did not include a mail attribute.',
          firstName: 'Ada',
          lastName: 'Lovelace',
        },
      ]);
    const onEnable = vi.fn().mockResolvedValue(undefined);

    render(
      <MosaicProvider>
        <AccessPanelContent
          defaultTab='connections'
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: { items: [] },
            ssoSetup: {
              eligibleDomains: ['acme.com'],
              onCreate,
              onSaveMetadata,
              onStartTest,
              onGetTestRuns,
              onEnable,
            },
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('menuitem', { name: 'Add SSO connection' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('New SSO connection')).toBeInTheDocument();
    expect(within(dialog).getByText('Select your identity provider')).toBeInTheDocument();
    expect(within(dialog).getByText('1 of 7')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Connection details')).toBeInTheDocument();
    expect(within(dialog).getByText('2 of 7')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await within(dialog).findByText('Create the SAML app')).toBeInTheDocument();
    expect(within(dialog).getByText('3 of 7')).toBeInTheDocument();
    expect(onCreate).toHaveBeenCalledWith({
      provider: 'saml_okta',
      name: 'Okta workforce',
      domain: 'acme.com',
    });

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Add attribute statements')).toBeInTheDocument();
    expect(within(dialog).getByText('4 of 7')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Assign users or groups')).toBeInTheDocument();
    expect(within(dialog).getByText('5 of 7')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Add your Okta application metadata')).toBeInTheDocument();
    expect(within(dialog).getByText('6 of 7')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Metadata URL'), 'https://idp.acme.com/metadata.xml');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));

    expect(await within(dialog).findByText('Test your connection')).toBeInTheDocument();
    expect(within(dialog).getByText('7 of 7')).toBeInTheDocument();
    expect(onSaveMetadata).toHaveBeenCalledTimes(1);
    expect(onStartTest).toHaveBeenCalledWith('ent_new_1');
    expect(within(dialog).getByRole('link', { name: 'Open in a new tab' })).toHaveAttribute(
      'href',
      'https://clerk.example.com/v1/enterprise_connections/ent_new_1/test',
    );
    expect(within(dialog).getByRole('button', { name: 'Continue' })).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Refresh results' }));
    const errorTitle = await within(dialog).findByText('Missing required email attribute');
    const errorBanner = errorTitle.closest('[role="alert"]');
    expect(errorBanner).toBeInstanceOf(HTMLElement);
    expect(errorBanner).toHaveTextContent('The SAML assertion did not include a mail attribute.');
    expect(errorBanner).toHaveTextContent('To fix this error, follow these steps:');
    const runSelect = within(dialog).getByRole('combobox', { name: /^Test runs/ });
    expect(runSelect).toHaveTextContent('Failed');
    expect(runSelect).toHaveTextContent(/Mar 16, 2026/);
    expect(runSelect).not.toHaveTextContent('Missing required email attribute');
    expect(within(dialog).getByText('Null')).toBeInTheDocument();
    expect(within(dialog).getByText('Not provided')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Continue' })).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Refresh results' }));
    await screen.findByText('Passed');
    const passedRunSelect = within(dialog).getByRole('combobox', { name: /^Test runs/ });
    expect(passedRunSelect).toHaveTextContent('Passed');
    expect(passedRunSelect).toHaveTextContent(/Mar 16, 2026/);
    expect(passedRunSelect).not.toHaveTextContent('ada@acme.com');
    const dataTable = within(dialog).getByRole('table', { name: 'Data received' });
    expect(within(dataTable).getByText('ada@acme.com')).toBeInTheDocument();
    expect(within(dialog).queryByText('To fix this error, follow these steps:')).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await within(dialog).findByText('SSO connection saved')).toBeInTheDocument();
    expect(onEnable).toHaveBeenCalledWith('ent_new_1');

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('runs the Add Directory Sync modal flow with token generation and group role mapping', async () => {
    const user = userEvent.setup();
    const onConfigure = vi.fn().mockResolvedValue({
      id: 'dir_new_1',
      enterpriseConnectionId: 'ent_okta_1',
      provider: 'okta',
      name: 'Okta workforce',
      endpointUrl: 'https://scim.clerk.example.com/v2/ent_okta_1',
      apiKey: 'scim_secret_123',
    });
    const onTest = vi.fn().mockResolvedValue({
      id: 'dir_new_1',
      status: 'success',
      createdAt: Date.UTC(2026, 2, 16, 17, 10),
      email: 'ada@acme.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      groups: [
        { id: 'grp_leads', name: 'Engineering Leads' },
        { id: 'grp_eng', name: 'Engineering' },
        { id: 'grp_fin', name: 'Finance' },
      ],
      roleMappings: [
        { groupId: 'grp_leads', roleKey: 'org:admin' },
        { groupId: 'grp_eng', roleKey: 'org:member' },
      ],
    });
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <MosaicProvider>
        <AccessPanelContent
          defaultTab='connections'
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: {
              items: [
                {
                  kind: 'sso',
                  id: 'ent_okta_1',
                  name: 'Okta Workforce',
                  provider: 'saml_okta',
                  active: true,
                  logoPublicUrl: null,
                  canManage: true,
                },
              ],
            },
            directorySetup: {
              roles: [
                { key: 'org:admin', name: 'Admin' },
                { key: 'org:member', name: 'Member' },
              ],
              defaultRoleName: 'Member',
              canManageRoles: true,
              onConfigure,
              onRotateToken: vi.fn(),
              onTest,
              onSave,
            },
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('menuitem', { name: 'Add Directory Sync' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('New Directory Sync connection')).toBeInTheDocument();
    expect(within(dialog).getByText('1 of 5')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Configure Directory Sync')).toBeInTheDocument();
    expect(within(dialog).getByText('2 of 5')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Continue' })).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Generate token' }));
    expect(await within(dialog).findByDisplayValue('scim_secret_123')).toBeInTheDocument();
    expect(onConfigure).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Verify attribute mapping')).toBeInTheDocument();
    expect(within(dialog).getByText('3 of 5')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Test your connection')).toBeInTheDocument();
    expect(within(dialog).getByText('4 of 5')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Refresh results' }));
    expect(await within(dialog).findByText('ada@acme.com')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Role mapping')).toBeInTheDocument();
    expect(within(dialog).getByText('5 of 5')).toBeInTheDocument();

    const roleTable = within(dialog).getByRole('table', { name: 'Role mapping' });
    expect(within(roleTable).getByText('Engineering Leads')).toBeInTheDocument();
    expect(within(roleTable).getByText('Engineering')).toBeInTheDocument();
    expect(within(roleTable).getByText('Finance')).toBeInTheDocument();
    expect(within(roleTable).getByText('Everyone else')).toBeInTheDocument();

    const reorderLeads = within(roleTable).getByRole('button', { name: 'Reorder Engineering Leads' });
    reorderLeads.focus();
    await user.keyboard('{ArrowDown}');

    await user.click(within(dialog).getByRole('switch', { name: 'Sync roles' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Directory Sync saved')).toBeInTheDocument();
    expect(onSave).toHaveBeenCalledWith(
      'ent_okta_1',
      expect.objectContaining({
        syncGroups: true,
        enterpriseConnectionId: 'ent_okta_1',
        roleMappings: [
          { groupId: 'grp_eng', roleKey: 'org:member' },
          { groupId: 'grp_leads', roleKey: 'org:admin' },
        ],
      }),
    );

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens Manage SSO connection, updates settings, tests, and deletes the connection', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onStartTest = vi
      .fn()
      .mockResolvedValue('https://clerk.example.com/v1/enterprise_connections/ent_okta_1/test');
    const onDelete = vi.fn().mockResolvedValue(undefined);

    function Harness() {
      const [runs, setRuns] = useState<ConnectionTestRun[]>([]);
      return (
        <MosaicProvider>
          <AccessPanelContent
            defaultTab='connections'
            data={{
              activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
              draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
              connections: {
                items: [
                  {
                    kind: 'sso',
                    id: 'ent_okta_1',
                    name: 'Okta Workforce',
                    provider: 'saml_okta',
                    active: true,
                    logoPublicUrl: null,
                    canManage: true,
                  },
                ],
              },
              ssoManage: {
                connections: [
                  {
                    id: 'ent_okta_1',
                    provider: 'saml_okta',
                    name: 'Okta Workforce',
                    domains: ['acme.com'],
                    acsUrl: 'https://clerk.example.com/v1/saml/acs/ent_okta_1',
                    spEntityId: 'https://clerk.example.com/v1/saml/metadata/ent_okta_1',
                    active: true,
                    mode: 'metadata',
                    metadataUrl: 'https://idp.acme.com/metadata.xml',
                    signOnUrl: '',
                    tokenUrl: '',
                    userInfoUrl: '',
                    issuer: '',
                    hasCertificate: true,
                    clientId: '',
                  },
                ],
                getRuns: () => runs,
                onSave,
                onStartTest,
                onRefreshTest: () => {
                  setRuns([
                    {
                      id: 'run_1',
                      status: 'success',
                      createdAt: Date.UTC(2026, 2, 16, 17, 6),
                      email: 'ada@acme.com',
                      firstName: 'Ada',
                      lastName: 'Lovelace',
                    },
                  ]);
                  return Promise.resolve();
                },
                onDelete,
              },
            }}
          />
        </MosaicProvider>
      );
    }

    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Manage Okta Workforce' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage' }));

    expect(screen.getByRole('heading', { name: 'Manage SSO connection' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('https://clerk.example.com/v1/saml/acs/ent_okta_1')).toBeInTheDocument();

    const nameInput = screen.getByLabelText('Name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Okta Engineering');
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Metadata URL')).toHaveValue('https://idp.acme.com/metadata.xml');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(
      'ent_okta_1',
      expect.objectContaining({ name: 'Okta Engineering', active: true, includeSettings: true }),
    );

    await user.click(screen.getByRole('button', { name: 'Test connection' }));
    expect(await screen.findByRole('link', { name: 'Open in a new tab' })).toHaveAttribute(
      'href',
      'https://clerk.example.com/v1/enterprise_connections/ent_okta_1/test',
    );
    await user.click(screen.getByRole('button', { name: 'Refresh results' }));
    await screen.findByText('Passed');

    await user.click(screen.getByRole('button', { name: 'Delete connection' }));
    const confirmDialog = screen.getByRole('alertdialog');
    await user.click(within(confirmDialog).getByRole('button', { name: 'Delete connection' }));
    expect(onDelete).toHaveBeenCalledWith('ent_okta_1');
  });

  it('opens Manage Directory Sync, rotates the SCIM token, updates role mappings, and saves', async () => {
    const user = userEvent.setup();
    const onRotateToken = vi.fn().mockResolvedValue('scim_rotated_999');
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);

    render(
      <MosaicProvider>
        <AccessPanelContent
          defaultTab='connections'
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: {
              items: [
                {
                  kind: 'directory',
                  id: 'dir_scim_1',
                  enterpriseConnectionId: 'ent_okta_1',
                  name: 'Engineering directory',
                  provider: 'okta',
                  enabled: true,
                  paused: false,
                  canManage: true,
                },
              ],
            },
            directoryManage: {
              roles: [
                { key: 'org:admin', name: 'Admin' },
                { key: 'org:member', name: 'Member' },
              ],
              defaultRoleName: 'Member',
              canManageRoles: true,
              getSnapshot: () => ({
                status: 'ready',
                snapshot: {
                  directory: {
                    id: 'dir_scim_1',
                    enterpriseConnectionId: 'ent_okta_1',
                    provider: 'okta',
                    name: 'Engineering directory',
                    endpointUrl: 'https://scim.clerk.example.com/v2/ent_okta_1',
                    apiKey: null,
                  },
                  enabled: true,
                  syncGroups: false,
                  credentialsConfigured: null,
                  groups: [
                    { id: 'grp_leads', name: 'Engineering Leads' },
                    { id: 'grp_eng', name: 'Engineering' },
                  ],
                  roleMappings: [
                    { groupId: 'grp_leads', roleKey: 'org:admin' },
                    { groupId: 'grp_eng', roleKey: 'org:member' },
                  ],
                  testRun: {
                    id: 'dir_scim_1',
                    status: 'success',
                    createdAt: Date.UTC(2026, 2, 16, 17, 10),
                    email: 'ada@acme.com',
                    firstName: 'Ada',
                    lastName: 'Lovelace',
                  },
                },
              }),
              onRotateToken,
              onSetCredentials: vi.fn(),
              onTest: vi.fn(),
              onSave,
              onDelete,
            },
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Manage Engineering directory' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage' }));

    expect(await screen.findByDisplayValue('https://scim.clerk.example.com/v2/ent_okta_1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Generate new token' }));
    expect(await screen.findByDisplayValue('scim_rotated_999')).toBeInTheDocument();
    expect(onRotateToken).toHaveBeenCalledWith('ent_okta_1');

    const roleTable = screen.getByRole('table', { name: 'Role mapping' });
    const reorderLeads = within(roleTable).getByRole('button', { name: 'Reorder Engineering Leads' });
    reorderLeads.focus();
    await user.keyboard('{ArrowDown}');

    await user.click(screen.getByRole('switch', { name: 'Sync roles' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(
      'ent_okta_1',
      expect.objectContaining({
        enabled: true,
        syncGroups: true,
        roleMappings: [
          { groupId: 'grp_eng', roleKey: 'org:member' },
          { groupId: 'grp_leads', roleKey: 'org:admin' },
        ],
      }),
    );
  });

  it('adds an email access policy through Add policy', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue({
      id: 'policy_new',
      isDefault: false,
      domains: [{ name: 'partner.com', affiliationVerified: false, ownershipVerified: false }],
      enrollmentMode: 'invite_automatically',
      status: null,
      authentication: null,
      canEdit: true,
    });

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: { items: [] },
            policyManage: {
              canManageDomains: true,
              canConfigureSso: true,
              canConfigureDirectorySync: true,
              ownedDomains: [],
              onCreate,
              onUpdate: vi.fn(),
              onPrepareOwnershipVerification: vi.fn(),
              onAttemptOwnershipVerification: vi.fn(),
              onPrepareAffiliationVerification: vi.fn(),
              onAttemptAffiliationVerification: vi.fn(),
            },
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    expect(screen.getByRole('heading', { name: 'Add policy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save policy' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Add' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Domain'), 'Partner.com');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('partner.com')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Invite automatically' }));
    await user.click(screen.getByRole('button', { name: 'Save policy' }));

    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        authKind: 'default',
        emailEnrollmentMode: 'invite_automatically',
        domains: [{ name: 'partner.com', affiliationVerified: false, ownershipVerified: false }],
      }),
      'active',
    );
  });

  it('verifies ownership via DNS TXT and creates an SSO policy as draft or active', async () => {
    const user = userEvent.setup();
    const onPrepareOwnershipVerification = vi.fn().mockResolvedValue({
      domain: 'enterprise.io',
      ownershipVerified: false,
      txtRecordName: '_clerk-ownership.enterprise.io',
      txtRecordValue: 'clerk-domain-verification=abc123',
    });
    const onAttemptOwnershipVerification = vi.fn().mockResolvedValue({
      domain: 'enterprise.io',
      ownershipVerified: true,
      txtRecordName: null,
      txtRecordValue: null,
    });
    const onCreate = vi.fn().mockResolvedValue({
      id: 'policy_sso_1',
      isDefault: false,
      domains: [{ name: 'enterprise.io', affiliationVerified: false, ownershipVerified: true }],
      enrollmentMode: 'sso',
      status: 'draft',
      authentication: {
        connections: [{ id: 'ent_okta_1', name: 'Okta Workforce', active: true }],
        directories: [],
        provisioning: 'jit',
        connectionRequired: true,
        fallback: null,
      },
      canEdit: true,
    });

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: {
              items: [
                {
                  kind: 'sso',
                  id: 'ent_okta_1',
                  name: 'Okta Workforce',
                  provider: 'saml_okta',
                  active: true,
                  logoPublicUrl: null,
                  canManage: true,
                },
              ],
            },
            policyManage: {
              canManageDomains: true,
              canConfigureSso: true,
              canConfigureDirectorySync: true,
              ownedDomains: [],
              onCreate,
              onUpdate: vi.fn(),
              onPrepareOwnershipVerification,
              onAttemptOwnershipVerification,
              onPrepareAffiliationVerification: vi.fn(),
              onAttemptAffiliationVerification: vi.fn(),
            },
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    await user.click(screen.getByRole('button', { name: 'Add' }));
    const addDialog = screen.getByRole('dialog');
    await user.type(within(addDialog).getByLabelText('Domain'), 'enterprise.io');
    await user.click(within(addDialog).getByRole('button', { name: 'Add' }));

    await user.click(screen.getByRole('radio', { name: 'Single sign-on (SSO)' }));
    expect(screen.getByText('Domain ownership must be verified to enable SSO')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Activate policy' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Verify' }));
    const verifyDialog = await screen.findByRole('dialog');
    expect(await within(verifyDialog).findByDisplayValue('_clerk-ownership.enterprise.io')).toBeInTheDocument();
    expect(within(verifyDialog).getByDisplayValue('clerk-domain-verification=abc123')).toBeInTheDocument();

    await user.click(within(verifyDialog).getByRole('button', { name: 'Verify' }));
    expect(onAttemptOwnershipVerification).toHaveBeenCalledWith('enterprise.io');
    expect(await screen.findByText('Ownership verified')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: /Connections/ }));
    await user.click(await screen.findByRole('option', { name: 'Okta Workforce' }));

    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Activate policy' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Remove connection' }));
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Activate policy' })).toBeDisabled();

    await user.click(screen.getByRole('combobox', { name: /Connections/ }));
    await user.click(await screen.findByRole('option', { name: 'Okta Workforce' }));

    await user.click(screen.getByRole('button', { name: 'Save as draft' }));
    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        authKind: 'sso',
        connectionIds: ['ent_okta_1'],
        ssoProvisioning: 'jit',
      }),
      'draft',
    );
  });

  it('verifies association and updates an existing policy in Manage policy', async () => {
    const user = userEvent.setup();
    const existingPolicy: AccessPolicy = {
      id: 'policy_email_1',
      isDefault: false,
      domains: [{ name: 'partner.io', affiliationVerified: false, ownershipVerified: false }],
      enrollmentMode: 'request_access',
      status: null,
      authentication: null,
      canEdit: true,
    };
    const verifiedPolicy: AccessPolicy = {
      ...existingPolicy,
      domains: [{ name: 'partner.io', affiliationVerified: true, ownershipVerified: false }],
    };
    const onPrepareAffiliationVerification = vi.fn().mockResolvedValue(existingPolicy);
    const onAttemptAffiliationVerification = vi.fn().mockResolvedValue(verifiedPolicy);
    const onUpdate = vi.fn().mockResolvedValue({ ...verifiedPolicy, enrollmentMode: 'invite_automatically' });

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [existingPolicy, defaultPolicy], page: 1, pageSize: 10, totalCount: 2 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: { items: [] },
            policyManage: {
              canManageDomains: true,
              canConfigureSso: true,
              canConfigureDirectorySync: true,
              ownedDomains: [],
              onCreate: vi.fn(),
              onUpdate,
              onPrepareOwnershipVerification: vi.fn(),
              onAttemptOwnershipVerification: vi.fn(),
              onPrepareAffiliationVerification,
              onAttemptAffiliationVerification,
            },
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Manage partner.io' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage' }));

    expect(screen.getByRole('heading', { name: 'Manage policy' })).toBeInTheDocument();
    expect(screen.getByText('Verify domain association to activate automatic enrollment')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Verify' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Email address'), 'admin@partner.io');
    await user.click(within(dialog).getByRole('button', { name: 'Send code' }));

    expect(onPrepareAffiliationVerification).toHaveBeenCalledWith('policy_email_1', 'partner.io', 'admin@partner.io');

    const otpInput = await within(dialog).findByRole('textbox', { name: 'Verification code' });
    await user.type(otpInput, '424242');
    await user.click(within(dialog).getByRole('button', { name: 'Verify' }));

    expect(onAttemptAffiliationVerification).toHaveBeenCalledWith('policy_email_1', 'partner.io', '424242');
    expect(await screen.findByText('Association verified')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Invite automatically' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdate).toHaveBeenCalledWith(
      'policy_email_1',
      expect.objectContaining({ emailEnrollmentMode: 'invite_automatically' }),
      'active',
    );
  });

  it('preserves unsaved policy draft state when navigating to Manage SSO connection and back', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue({
      id: 'policy_sso_draft',
      isDefault: false,
      domains: [{ name: 'enterprise.io', affiliationVerified: false, ownershipVerified: true }],
      enrollmentMode: 'sso',
      status: 'draft',
      authentication: {
        connections: [{ id: 'ent_okta_1', name: 'Okta Workforce', active: true }],
        directories: [],
        provisioning: 'jit',
        connectionRequired: true,
        fallback: null,
      },
      canEdit: true,
    });

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: {
              items: [
                {
                  kind: 'sso',
                  id: 'ent_okta_1',
                  name: 'Okta Workforce',
                  provider: 'saml_okta',
                  active: true,
                  logoPublicUrl: null,
                  canManage: true,
                },
              ],
            },
            policyManage: {
              canManageDomains: true,
              canConfigureSso: true,
              canConfigureDirectorySync: true,
              ownedDomains: ['enterprise.io'],
              onCreate,
              onUpdate: vi.fn(),
              onPrepareOwnershipVerification: vi.fn(),
              onAttemptOwnershipVerification: vi.fn(),
              onPrepareAffiliationVerification: vi.fn(),
              onAttemptAffiliationVerification: vi.fn(),
            },
            ssoManage: {
              connections: [
                {
                  id: 'ent_okta_1',
                  provider: 'saml_okta',
                  name: 'Okta Workforce',
                  domains: ['enterprise.io'],
                  acsUrl: 'https://clerk.example.com/v1/saml/acs/ent_okta_1',
                  spEntityId: 'https://clerk.example.com/v1/saml/metadata/ent_okta_1',
                  active: true,
                  mode: 'metadata',
                  metadataUrl: 'https://idp.example.com/metadata.xml',
                  signOnUrl: '',
                  tokenUrl: '',
                  userInfoUrl: '',
                  issuer: '',
                  hasCertificate: true,
                  clientId: '',
                },
              ],
              onSave: vi.fn(),
              onStartTest: vi.fn(),
              onRefreshTest: vi.fn().mockResolvedValue(undefined),
              onDelete: vi.fn(),
            },
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    await user.click(screen.getByRole('button', { name: 'Add' }));
    const addDialog = screen.getByRole('dialog');
    await user.type(within(addDialog).getByLabelText('Domain'), 'enterprise.io');
    await user.click(within(addDialog).getByRole('button', { name: 'Add' }));

    await user.click(screen.getByRole('radio', { name: 'Single sign-on (SSO)' }));
    await user.click(screen.getByRole('combobox', { name: /Connections/ }));
    await user.click(await screen.findByRole('option', { name: 'Okta Workforce' }));

    await user.click(screen.getByRole('button', { name: 'Manage connection' }));
    expect(await screen.findByRole('heading', { name: 'Manage SSO connection' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to Add policy' }));
    expect(await screen.findByRole('heading', { name: 'Add policy' })).toBeInTheDocument();
    expect(screen.getByText('enterprise.io')).toBeInTheDocument();
    expect(screen.getByText('Ownership verified')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Save as draft' }));
    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        authKind: 'sso',
        domains: [{ name: 'enterprise.io', affiliationVerified: false, ownershipVerified: true }],
        connectionIds: ['ent_okta_1'],
      }),
      'draft',
    );
  });

  it('shows delete errors inside the Confirmation alertdialog without dismissing it', async () => {
    const user = userEvent.setup();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onDelete = vi.fn().mockRejectedValue(new Error('boom'));

    try {
      render(
        <MosaicProvider>
          <AccessPanelContent
            defaultTab='connections'
            data={{
              activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
              draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
              connections: {
                items: [
                  {
                    kind: 'sso',
                    id: 'ent_okta_1',
                    name: 'Okta Workforce',
                    provider: 'saml_okta',
                    active: true,
                    logoPublicUrl: null,
                    canManage: true,
                  },
                ],
              },
              ssoManage: {
                connections: [
                  {
                    id: 'ent_okta_1',
                    provider: 'saml_okta',
                    name: 'Okta Workforce',
                    domains: ['acme.com'],
                    acsUrl: 'https://clerk.example.com/v1/saml/acs/ent_okta_1',
                    spEntityId: 'https://clerk.example.com/v1/saml/metadata/ent_okta_1',
                    active: true,
                    mode: 'metadata',
                    metadataUrl: 'https://idp.acme.com/metadata.xml',
                    signOnUrl: '',
                    tokenUrl: '',
                    userInfoUrl: '',
                    issuer: '',
                    hasCertificate: true,
                    clientId: '',
                  },
                ],
                onSave: vi.fn(),
                onStartTest: vi.fn(),
                onRefreshTest: vi.fn().mockResolvedValue(undefined),
                onDelete,
              },
            }}
          />
        </MosaicProvider>,
      );

      await user.click(screen.getByRole('button', { name: 'Manage Okta Workforce' }));
      await user.click(screen.getByRole('menuitem', { name: 'Manage' }));
      await user.click(screen.getByRole('button', { name: 'Delete connection' }));

      const confirmDialog = screen.getByRole('alertdialog');
      await user.click(within(confirmDialog).getByRole('button', { name: 'Delete connection' }));

      expect(await within(confirmDialog).findByRole('alert')).toHaveTextContent(
        'Could not delete the connection. Try again.',
      );
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    } finally {
      consoleError.mockRestore();
    }
  });

  it('shows a trailing Select a connection dropdown while additional SSO connections remain available', async () => {
    const user = userEvent.setup();

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: {
              items: [
                {
                  kind: 'sso',
                  id: 'ent_okta_1',
                  name: 'Okta Workforce',
                  provider: 'saml_okta',
                  active: true,
                  logoPublicUrl: null,
                  canManage: true,
                },
                {
                  kind: 'sso',
                  id: 'ent_oidc_1',
                  name: 'Custom OIDC',
                  provider: 'oidc_custom',
                  active: true,
                  logoPublicUrl: null,
                  canManage: true,
                },
              ],
            },
            policyManage: {
              canManageDomains: true,
              canConfigureSso: true,
              canConfigureDirectorySync: true,
              ownedDomains: ['enterprise.io'],
              onCreate: vi.fn(),
              onUpdate: vi.fn(),
              onPrepareOwnershipVerification: vi.fn(),
              onAttemptOwnershipVerification: vi.fn(),
              onPrepareAffiliationVerification: vi.fn(),
              onAttemptAffiliationVerification: vi.fn(),
            },
            onAddSsoConnection: vi.fn(),
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    await user.click(screen.getByRole('radio', { name: 'Single sign-on (SSO)' }));

    expect(screen.getAllByRole('combobox', { name: /Connections/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Add connection' })).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: /Connections/ }));
    await user.click(await screen.findByRole('option', { name: 'Okta Workforce' }));

    const afterFirstSelect = screen.getAllByRole('combobox', { name: /Connections/ });
    expect(afterFirstSelect).toHaveLength(2);
    expect(afterFirstSelect[0]).toHaveTextContent('Okta Workforce');
    expect(afterFirstSelect[1]).toHaveTextContent('Select a connection');
    expect(screen.getByRole('button', { name: 'Add connection' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Add' })).toHaveLength(1);

    await user.click(afterFirstSelect[1]);
    await user.click(await screen.findByRole('option', { name: 'Custom OIDC' }));

    const afterSecondSelect = screen.getAllByRole('combobox', { name: /Connections/ });
    expect(afterSecondSelect).toHaveLength(2);
    expect(afterSecondSelect[0]).toHaveTextContent('Okta Workforce');
    expect(afterSecondSelect[1]).toHaveTextContent('Custom OIDC');
    expect(screen.queryByText('Select a connection')).not.toBeInTheDocument();
  });

  it('automatically selects a newly created SSO connection added from Add policy', async () => {
    const user = userEvent.setup();

    function Harness() {
      const [items, setItems] = useState<AccessConnection[]>([]);
      return (
        <MosaicProvider>
          <AccessPanelContent
            data={{
              activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
              draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
              connections: { items },
              policyManage: {
                canManageDomains: true,
                canConfigureSso: true,
                canConfigureDirectorySync: true,
                ownedDomains: ['enterprise.io'],
                onCreate: vi.fn(),
                onUpdate: vi.fn(),
                onPrepareOwnershipVerification: vi.fn(),
                onAttemptOwnershipVerification: vi.fn(),
                onPrepareAffiliationVerification: vi.fn(),
                onAttemptAffiliationVerification: vi.fn(),
              },
              ssoSetup: {
                eligibleDomains: ['enterprise.io'],
                onCreate: values => {
                  const id = 'ent_created_1';
                  setItems(prev => [
                    ...prev,
                    {
                      kind: 'sso',
                      id,
                      name: values.name,
                      provider: values.provider,
                      active: false,
                      logoPublicUrl: null,
                      canManage: true,
                    },
                  ]);
                  return Promise.resolve({
                    id,
                    provider: values.provider,
                    name: values.name,
                    domains: [values.domain],
                    acsUrl: 'https://clerk.example.com/v1/saml/acs/ent_created_1',
                    spEntityId: 'https://clerk.example.com/v1/saml/metadata/ent_created_1',
                  });
                },
                onSaveMetadata: vi.fn(),
                onStartTest: vi.fn(),
                onGetTestRuns: vi.fn().mockResolvedValue([]),
                onEnable: vi.fn(),
              },
            }}
          />
        </MosaicProvider>
      );
    }

    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    await user.click(screen.getByRole('radio', { name: 'Single sign-on (SSO)' }));
    await user.click(screen.getByRole('button', { name: 'Add connection' }));

    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await within(dialog).findByRole('heading', { name: 'Create the SAML app' });
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    const comboboxes = screen.getAllByRole('combobox', { name: /Connections/ });
    expect(comboboxes).toHaveLength(1);
    expect(comboboxes[0]).toHaveTextContent('Okta workforce');
    expect(screen.queryByText('Select a connection')).not.toBeInTheDocument();
  });

  it('automatically selects a newly created Directory Sync added from Add policy', async () => {
    const user = userEvent.setup();

    function Harness() {
      const [items, setItems] = useState<AccessConnection[]>([
        {
          kind: 'sso',
          id: 'ent_okta_1',
          name: 'Okta Workforce',
          provider: 'saml_okta',
          active: true,
          logoPublicUrl: null,
          canManage: true,
        },
      ]);
      return (
        <MosaicProvider>
          <AccessPanelContent
            data={{
              activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
              draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
              connections: { items },
              policyManage: {
                canManageDomains: true,
                canConfigureSso: true,
                canConfigureDirectorySync: true,
                ownedDomains: ['enterprise.io'],
                onCreate: vi.fn(),
                onUpdate: vi.fn(),
                onPrepareOwnershipVerification: vi.fn(),
                onAttemptOwnershipVerification: vi.fn(),
                onPrepareAffiliationVerification: vi.fn(),
                onAttemptAffiliationVerification: vi.fn(),
              },
              directorySetup: {
                roles: [
                  { key: 'org:admin', name: 'Admin' },
                  { key: 'org:member', name: 'Member' },
                ],
                defaultRoleName: 'Member',
                canManageRoles: true,
                onConfigure: values => {
                  const id = 'dir_created_1';
                  setItems(prev => [
                    ...prev,
                    {
                      kind: 'directory',
                      id,
                      enterpriseConnectionId: values.enterpriseConnectionId,
                      name: values.name,
                      provider: values.provider,
                      enabled: true,
                      paused: false,
                      canManage: true,
                    },
                  ]);
                  return Promise.resolve({
                    id,
                    enterpriseConnectionId: values.enterpriseConnectionId,
                    provider: values.provider,
                    name: values.name,
                    endpointUrl: 'https://scim.clerk.example.com/v2/ent_okta_1',
                    apiKey: 'scim_secret_123',
                  });
                },
                onRotateToken: vi.fn(),
                onTest: vi.fn(),
                onSave: vi.fn(),
              },
            }}
          />
        </MosaicProvider>
      );
    }

    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    await user.click(screen.getByRole('radio', { name: 'Single sign-on (SSO)' }));
    await user.click(screen.getByRole('combobox', { name: /Connections/ }));
    await user.click(await screen.findByRole('option', { name: 'Okta Workforce' }));
    await user.click(screen.getByRole('radio', { name: 'Sync from directory' }));
    await user.click(screen.getByRole('button', { name: 'Add directory' }));

    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Generate token' }));
    await within(dialog).findByDisplayValue('scim_secret_123');
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    expect(screen.getByRole('combobox', { name: /^Directory/ })).toHaveTextContent('Okta workforce');
    expect(screen.queryByText('Select a directory')).not.toBeInTheDocument();

    const fallbackGroup = screen.getByRole('radiogroup', { name: 'Users not in directory' });
    expect(within(fallbackGroup).getByRole('radio', { name: 'Block sign-in' })).toBeChecked();
    await user.click(within(fallbackGroup).getByRole('radio', { name: 'Request access' }));
    expect(within(fallbackGroup).getByRole('radio', { name: 'Request access' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Sync from directory' })).toBeChecked();
  });

  it('shows Sync from directory disabled with a support tooltip when self-serve Directory Sync is unavailable', async () => {
    const user = userEvent.setup();

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: { items: [] },
            policyManage: {
              canManageDomains: true,
              canConfigureSso: true,
              canConfigureDirectorySync: false,
              ownedDomains: ['enterprise.io'],
              onCreate: vi.fn(),
              onUpdate: vi.fn(),
              onPrepareOwnershipVerification: vi.fn(),
              onAttemptOwnershipVerification: vi.fn(),
              onPrepareAffiliationVerification: vi.fn(),
              onAttemptAffiliationVerification: vi.fn(),
            },
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    await user.click(screen.getByRole('radio', { name: 'Single sign-on (SSO)' }));

    const directoryRadio = screen.getByRole('radio', { name: 'Sync from directory' });
    expect(directoryRadio).toBeDisabled();

    await user.hover(screen.getByText('Sync from directory'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Contact support to enable Directory Sync for your organization.',
    );
  });

  it('disables Close during ownership preparation and enables it once the challenge loads', async () => {
    const user = userEvent.setup();
    let resolvePrepare!: (value: {
      domain: string;
      ownershipVerified: boolean;
      txtRecordName: string | null;
      txtRecordValue: string | null;
    }) => void;
    const onPrepareOwnershipVerification = vi.fn().mockImplementation(
      () =>
        new Promise(resolve => {
          resolvePrepare = resolve;
        }),
    );

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: { items: [] },
            policyManage: {
              canManageDomains: true,
              canConfigureSso: true,
              canConfigureDirectorySync: true,
              ownedDomains: [],
              onCreate: vi.fn(),
              onUpdate: vi.fn(),
              onPrepareOwnershipVerification,
              onAttemptOwnershipVerification: vi.fn(),
              onPrepareAffiliationVerification: vi.fn(),
              onAttemptAffiliationVerification: vi.fn(),
            },
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    await user.click(screen.getByRole('button', { name: 'Add' }));
    const addDialog = screen.getByRole('dialog');
    await user.type(within(addDialog).getByLabelText('Domain'), 'pending.acme.com');
    await user.click(within(addDialog).getByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('radio', { name: 'Single sign-on (SSO)' }));
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    const verifyDialog = await screen.findByRole('dialog');
    const closeButton = within(verifyDialog).getByText('Close').closest('button');
    expect(closeButton).toBeDisabled();

    resolvePrepare({
      domain: 'pending.acme.com',
      ownershipVerified: false,
      txtRecordName: '_clerk-ownership.pending.acme.com',
      txtRecordValue: 'clerk-verify-123',
    });

    expect(await within(verifyDialog).findByDisplayValue('clerk-verify-123')).toBeInTheDocument();
    expect(within(verifyDialog).getByText('Close').closest('button')).toBeEnabled();
  });

  it('clears a stale association resend error when closing and reopening the dialog', async () => {
    const user = userEvent.setup();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const policy: AccessPolicy = {
      id: 'policy_email_1',
      isDefault: false,
      domains: [{ name: 'acme.io', affiliationVerified: false, ownershipVerified: false }],
      enrollmentMode: 'invite_automatically',
      status: null,
      authentication: null,
      canEdit: true,
    };
    const onPrepareAffiliationVerification = vi
      .fn()
      .mockResolvedValueOnce(policy)
      .mockRejectedValueOnce(new Error('resend failed'))
      .mockResolvedValueOnce(policy);

    try {
      render(
        <MosaicProvider>
          <AccessPanelContent
            data={{
              activePolicies: { items: [policy, defaultPolicy], page: 1, pageSize: 10, totalCount: 2 },
              draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
              connections: { items: [] },
              policyManage: {
                canManageDomains: true,
                canConfigureSso: false,
                canConfigureDirectorySync: false,
                ownedDomains: [],
                onCreate: vi.fn(),
                onUpdate: vi.fn(),
                onPrepareOwnershipVerification: vi.fn(),
                onAttemptOwnershipVerification: vi.fn(),
                onPrepareAffiliationVerification,
                onAttemptAffiliationVerification: vi.fn(),
              },
            }}
          />
        </MosaicProvider>,
      );

      await user.click(screen.getByRole('button', { name: 'Manage acme.io' }));
      await user.click(screen.getByRole('menuitem', { name: 'Manage' }));
      await user.click(screen.getByRole('button', { name: 'Verify' }));

      let dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByLabelText('Email address'), 'ada@acme.io');
      await user.click(within(dialog).getByRole('button', { name: 'Send code' }));
      await within(dialog).findByRole('button', { name: 'Resend code' });

      await user.click(within(dialog).getByRole('button', { name: 'Resend code' }));
      await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent(/\S/));

      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Verify' }));
      dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByLabelText('Email address'), 'ada@acme.io');
      await user.click(within(dialog).getByRole('button', { name: 'Send code' }));
      await within(dialog).findByRole('button', { name: 'Resend code' });

      expect(within(dialog).getByRole('alert')).toHaveTextContent('');
    } finally {
      consoleError.mockRestore();
    }
  });

  it('prevents returning to provider selection after SSO creation and clears prior test runs when metadata is re-saved', async () => {
    const user = userEvent.setup();
    const createdConnection = {
      id: 'ent_sso_new',
      provider: 'saml_okta' as const,
      name: 'Okta workforce',
      domains: ['acme.com'],
      acsUrl: 'https://clerk.example.com/v1/saml/acs/ent_sso_new',
      spEntityId: 'https://clerk.example.com/v1/saml/metadata/ent_sso_new',
    };
    const onCreate = vi.fn().mockResolvedValue(createdConnection);
    const onSaveMetadata = vi.fn().mockResolvedValue(createdConnection);
    const onStartTest = vi.fn().mockResolvedValue('https://clerk.example.com/test/ent_sso_new');
    const onGetTestRuns = vi.fn().mockResolvedValue([
      {
        id: 'run_pass_1',
        status: 'success',
        createdAt: Date.UTC(2026, 2, 16, 17, 6),
        email: 'ada@acme.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
      },
    ]);

    render(
      <MosaicProvider>
        <AccessPanelContent
          defaultTab='connections'
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: { items: [] },
            ssoSetup: {
              eligibleDomains: ['acme.com'],
              onCreate,
              onSaveMetadata,
              onStartTest,
              onGetTestRuns,
              onEnable: vi.fn(),
            },
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('menuitem', { name: 'Add SSO connection' }));

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(onCreate).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole('button', { name: 'Back' }));
    expect(within(dialog).getByRole('button', { name: 'Back' })).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));

    await user.type(within(dialog).getByLabelText('Metadata URL'), 'https://idp.acme.com/metadata.xml');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));

    await user.click(within(dialog).getByRole('button', { name: 'Refresh results' }));
    await within(dialog).findByText('Passed');
    expect(within(dialog).getByRole('button', { name: 'Continue' })).toBeEnabled();

    await user.click(within(dialog).getByRole('button', { name: 'Back' }));
    const metadataInput = within(dialog).getByLabelText('Metadata URL');
    await user.clear(metadataInput);
    await user.type(metadataInput, 'https://idp.acme.com/metadata-v2.xml');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));

    expect(within(dialog).queryByText('Passed')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Continue' })).toBeDisabled();
  });

  it('hides the default policy, sign-in defaults and enrollment choices in connections mode and saves an SSO policy', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn((): Promise<AccessPolicy> => Promise.resolve({ ...defaultPolicy, id: 'policy_new' }));
    const connections: AccessConnection[] = [
      {
        kind: 'sso',
        id: 'ent_okta_1',
        name: 'Okta Workforce',
        provider: 'saml_okta',
        active: true,
        logoPublicUrl: null,
      },
      {
        kind: 'directory',
        id: 'dir_scim_1',
        enterpriseConnectionId: 'ent_okta_1',
        name: 'Engineering directory',
        provider: 'okta',
        enabled: true,
        paused: false,
      },
    ];

    render(
      <MosaicProvider>
        <AccessPanelContent
          mode='connections'
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: { items: connections },
            policyManage: {
              canConfigureSso: true,
              canConfigureDirectorySync: true,
              ownedDomains: ['acme.com'],
              onCreate,
              onUpdate: vi.fn(),
              onPrepareOwnershipVerification: vi.fn(),
              onAttemptOwnershipVerification: vi.fn(),
              onPrepareAffiliationVerification: vi.fn(),
              onAttemptAffiliationVerification: vi.fn(),
            },
          }}
        />
      </MosaicProvider>,
    );

    expect(screen.queryByText('Everyone')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    expect(await screen.findByText('Authentication')).toBeInTheDocument();
    expect(screen.queryByText('Enrollment')).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Domain' }), 'acme.com');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    await user.click(await screen.findByRole('combobox', { name: /Connections/ }));
    await user.click(await screen.findByRole('option', { name: /Okta Workforce/ }));
    await user.click(await screen.findByRole('combobox', { name: /Directory/ }));
    await user.click(await screen.findByRole('option', { name: /Engineering directory/ }));
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Activate policy' }));
    await waitFor(() =>
      expect(onCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          authKind: 'sso',
          connectionIds: ['ent_okta_1'],
          ssoProvisioning: 'directory',
          directoryId: 'dir_scim_1',
          fallback: 'blocked',
        }),
        'active',
      ),
    );
  });

  it('saves a policy with Directory Sync and no SSO connection in connections mode', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn((): Promise<AccessPolicy> => Promise.resolve({ ...defaultPolicy, id: 'policy_new' }));
    const directory: AccessConnection = {
      kind: 'directory',
      id: 'dir_standalone',
      enterpriseConnectionId: 'dir_standalone',
      name: 'Engineering directory',
      provider: 'okta',
      enabled: true,
      paused: false,
    };

    render(
      <MosaicProvider>
        <AccessPanelContent
          mode='connections'
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            connections: { items: [directory] },
            policyManage: {
              canConfigureSso: true,
              canConfigureDirectorySync: true,
              ownedDomains: ['acme.com'],
              onCreate,
              onUpdate: vi.fn(),
              onPrepareOwnershipVerification: vi.fn(),
              onAttemptOwnershipVerification: vi.fn(),
              onPrepareAffiliationVerification: vi.fn(),
              onAttemptAffiliationVerification: vi.fn(),
            },
          }}
        />
      </MosaicProvider>,
    );

    expect(screen.getByRole('columnheader', { name: 'Directory Sync' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    expect(await screen.findByRole('heading', { name: 'Directory Sync' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Domain' }), 'acme.com');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Activate policy' })).toBeDisabled();

    await user.click(await screen.findByRole('combobox', { name: /Directory/ }));
    await user.click(await screen.findByRole('option', { name: /Engineering directory/ }));
    await user.click(screen.getByRole('button', { name: 'Activate policy' }));

    await waitFor(() =>
      expect(onCreate).toHaveBeenCalledWith(
        expect.objectContaining({ connectionIds: [], ssoProvisioning: 'directory', directoryId: 'dir_standalone' }),
        'active',
      ),
    );
  });
});
