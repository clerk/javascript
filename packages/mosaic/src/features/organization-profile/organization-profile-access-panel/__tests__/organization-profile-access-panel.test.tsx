import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { MosaicProvider } from '../../../../mosaic-provider';
import { AccessPanelContent } from '../organization-profile-access-panel';
import type {
  AccessDirectoryConnection,
  AccessDirectoryConnectionListPage,
  AccessPolicy,
  AccessSsoConnection,
  AccessSsoConnectionListPage,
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

function ssoPage(
  items: AccessSsoConnection[] = [],
  overrides: Partial<AccessSsoConnectionListPage> = {},
): AccessSsoConnectionListPage {
  return {
    items,
    page: 1,
    pageSize: 10,
    totalCount: items.length,
    ...overrides,
  };
}

function directoryPage(
  items: AccessDirectoryConnection[] = [],
  overrides: Partial<AccessDirectoryConnectionListPage> = {},
): AccessDirectoryConnectionListPage {
  return {
    items,
    page: 1,
    pageSize: 10,
    totalCount: items.length,
    ...overrides,
  };
}

describe('OrganizationProfileAccessPanelView', () => {
  it('renders separate SSO and Directory Sync tables, Add buttons, and row action menus', async () => {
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
      name: 'Engineering directory',
      provider: 'okta',
      enabled: true,
      paused: false,
      canManage: true,
    };

    const pausedDirectory: AccessDirectoryConnection = {
      kind: 'directory',
      id: 'dir_google_1',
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
            ssoConnections: ssoPage([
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
                id: 'ent_entra_1',
                name: 'Microsoft Entra ID',
                provider: 'saml_microsoft',
                active: false,
                logoPublicUrl: null,
                canManage: true,
              },
            ]),
            directories: directoryPage([engineeringDirectory, pausedDirectory]),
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

    const ssoTable = screen.getByRole('table', { name: 'SSO' });
    expect(within(ssoTable).getByText('Okta Workforce')).toBeInTheDocument();
    expect(within(ssoTable).getByText('Microsoft Entra ID')).toBeInTheDocument();
    expect(within(ssoTable).getByText('Active')).toBeInTheDocument();
    expect(within(ssoTable).getByText('Inactive')).toBeInTheDocument();

    const directoryTable = screen.getByRole('table', { name: 'Directory Sync' });
    expect(within(directoryTable).getByText('Engineering directory')).toBeInTheDocument();
    expect(within(directoryTable).getByText('Google Workspace directory')).toBeInTheDocument();
    expect(within(directoryTable).getByText('Active')).toBeInTheDocument();
    expect(within(directoryTable).getByText('Paused')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Manage Okta Workforce' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage' }));
    expect(onManageSsoConnection).toHaveBeenCalledWith('ent_okta_1');

    await user.click(screen.getByRole('button', { name: 'Manage Engineering directory' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage' }));
    expect(onManageDirectoryConnection).toHaveBeenCalledWith(engineeringDirectory);

    await user.click(screen.getByRole('button', { name: 'Add SSO connection' }));
    expect(onAddSsoConnection).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Add Directory Sync' }));
    expect(onAddDirectoryConnection).toHaveBeenCalledTimes(1);
  });

  it('paginates SSO and Directory Sync tables independently and isolates errors to the failing table', async () => {
    const user = userEvent.setup();
    const onSsoPageChange = vi.fn();
    const onDirectoryPageChange = vi.fn();
    const onDirectoryRetry = vi.fn();

    render(
      <MosaicProvider>
        <AccessPanelContent
          defaultTab='connections'
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            ssoConnections: ssoPage(
              [
                {
                  kind: 'sso',
                  id: 'ent_1',
                  name: 'Okta Workforce',
                  provider: 'saml_okta',
                  active: true,
                  logoPublicUrl: null,
                  canManage: true,
                },
              ],
              { page: 1, pageSize: 1, totalCount: 2, onPageChange: onSsoPageChange },
            ),
            directories: directoryPage([], {
              page: 1,
              pageSize: 1,
              totalCount: 2,
              isError: true,
              onPageChange: onDirectoryPageChange,
              onRetry: onDirectoryRetry,
            }),
          }}
        />
      </MosaicProvider>,
    );

    const ssoTable = screen.getByRole('table', { name: 'SSO' });
    expect(within(ssoTable).getByText('Okta Workforce')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next SSO connections page' }));
    expect(onSsoPageChange).toHaveBeenCalledWith(2);

    expect(screen.getByText('Could not load Directory Sync connections.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onDirectoryRetry).toHaveBeenCalledTimes(1);
  });

  it('keeps tabs interactive while tables are loading and renders skeletons inside each tab', async () => {
    const user = userEvent.setup();

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [], page: 1, pageSize: 10, totalCount: 0, isLoading: true },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0, isLoading: true },
            ssoConnections: ssoPage([], { isLoading: true }),
            directories: directoryPage([], { isLoading: true }),
            onAddPolicy: vi.fn(),
            onAddSsoConnection: vi.fn(),
            onAddDirectoryConnection: vi.fn(),
          }}
        />
      </MosaicProvider>,
    );

    expect(screen.getByRole('table', { name: 'Access policies' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Add policy' })).toBeDisabled();

    await user.click(screen.getByRole('tab', { name: 'Connections' }));

    expect(screen.getByRole('table', { name: 'SSO' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('table', { name: 'Directory Sync' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Add SSO connection' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add Directory Sync' })).toBeDisabled();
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
            ssoConnections: ssoPage(),
            directories: directoryPage(),
          }}
        />
      </MosaicProvider>,
    );

    expect(screen.getByText('Everyone')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Inactive' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add policy' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Connections' }));
    expect(screen.getByText('No SSO connections')).toBeInTheDocument();
    expect(screen.getByText('No Directory Sync connections')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add SSO connection' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Directory Sync' })).not.toBeInTheDocument();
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
            ssoConnections: ssoPage(),
            directories: directoryPage([
              {
                kind: 'directory',
                id: 'dir_disabled_paused',
                name: 'Disabled paused directory',
                provider: 'okta',
                enabled: false,
                paused: true,
              },
            ]),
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
    const directoryTable = screen.getByRole('table', { name: 'Directory Sync' });
    expect(within(directoryTable).getByText('Disabled paused directory')).toBeInTheDocument();
    expect(within(directoryTable).getByText('Inactive')).toBeInTheDocument();
    expect(within(directoryTable).queryByText('Paused')).not.toBeInTheDocument();
  });

  it('runs the Add SSO connection modal flow including the redesigned test results screen', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue({
      id: 'ent_new_1',
      provider: 'saml_okta',
      name: 'Okta Workforce',
      acsUrl: 'https://clerk.example.com/v1/saml/acs/ent_new_1',
      spEntityId: 'https://clerk.example.com/v1/saml/metadata/ent_new_1',
    });
    const onSaveMetadata = vi.fn().mockResolvedValue({
      id: 'ent_new_1',
      provider: 'saml_okta',
      name: 'Okta Workforce',
      acsUrl: 'https://clerk.example.com/v1/saml/acs/ent_new_1',
      spEntityId: 'https://clerk.example.com/v1/saml/metadata/ent_new_1',
    });
    const onStartTest = vi.fn().mockResolvedValue('https://clerk.example.com/v1/sso_connections/ent_new_1/test');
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
            ssoConnections: ssoPage(),
            directories: directoryPage(),
            ssoSetup: {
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

    await user.click(screen.getByRole('button', { name: 'Add SSO connection' }));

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
      name: 'Okta Workforce',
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
      'https://clerk.example.com/v1/sso_connections/ent_new_1/test',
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

    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('runs the Add Directory Sync modal flow with token generation and group role mapping', async () => {
    const user = userEvent.setup();
    const onConfigure = vi.fn().mockResolvedValue({
      id: 'dir_new_1',
      provider: 'okta',
      name: 'Okta Workforce',
      endpointUrl: 'https://scim.clerk.example.com/v2/dir_new_1',
      apiKey: 'scim_secret_123',
    });
    const onTest = vi.fn().mockResolvedValue({
      id: 'dir_new_1',
      status: 'success',
      createdAt: Date.UTC(2026, 2, 16, 17, 10),
      email: 'ada@acme.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      userActive: true,
      userProvisionedAt: Date.UTC(2026, 2, 16, 17, 10),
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
            ssoConnections: ssoPage(),
            directories: directoryPage(),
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

    await user.click(screen.getByRole('button', { name: 'Add Directory Sync' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('New Directory Sync connection')).toBeInTheDocument();
    expect(within(dialog).getByText('1 of 4')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Configure')).toBeInTheDocument();
    expect(within(dialog).getByText('2 of 4')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Change' })).not.toBeInTheDocument();
    const instructionsButton = within(dialog).getByRole('button', { name: 'View instructions' });
    expect(instructionsButton).toHaveAttribute('aria-expanded', 'false');
    await user.click(instructionsButton);
    expect(instructionsButton).toHaveAttribute('aria-expanded', 'true');
    expect(
      within(dialog).getByText('In the Okta Admin Console, open the application used for your SSO connection.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Continue' })).toBeDisabled();
    expect(
      within(dialog).getByText('This token is only shown once, generate a new token if you lose it.'),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Generate token' }));
    expect(await within(dialog).findByDisplayValue('scim_secret_123')).toBeInTheDocument();
    expect(onConfigure).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Map attributes')).toBeInTheDocument();
    expect(within(dialog).getByText('Test provisioning')).toBeInTheDocument();
    expect(within(dialog).getByText('3 of 4')).toBeInTheDocument();
    expect(await within(dialog).findByText('ada@acme.com')).toBeInTheDocument();
    expect(within(dialog).getByText('Ada Lovelace')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(within(dialog).getByText('Role mapping')).toBeInTheDocument();
    expect(within(dialog).getByText('4 of 4')).toBeInTheDocument();

    const roleTable = within(dialog).getByRole('table', { name: 'Role mapping' });
    expect(within(roleTable).getByText('Engineering Leads')).toBeInTheDocument();
    expect(within(roleTable).getByText('Engineering')).toBeInTheDocument();
    expect(within(roleTable).getByText('Finance')).toBeInTheDocument();
    expect(within(roleTable).getByText('Everyone else')).toBeInTheDocument();

    const reorderLeads = within(roleTable).getByRole('button', { name: 'Reorder Engineering Leads' });
    reorderLeads.focus();
    await user.keyboard('{ArrowDown}');

    await user.click(within(dialog).getByRole('switch', { name: 'Sync roles' }));
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await within(dialog).findByText('Directory Sync connection saved')).toBeInTheDocument();
    expect(onSave).toHaveBeenCalledWith(
      'dir_new_1',
      expect.objectContaining({
        syncGroups: true,
        roleMappings: [
          { groupId: 'grp_eng', roleKey: 'org:member' },
          { groupId: 'grp_leads', roleKey: 'org:admin' },
        ],
      }),
    );

    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens Manage SSO connection, updates settings, tests, and deletes the connection', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onStartTest = vi.fn().mockResolvedValue('https://clerk.example.com/v1/sso_connections/ent_okta_1/test');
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
              ssoConnections: ssoPage([
                {
                  kind: 'sso',
                  id: 'ent_okta_1',
                  name: 'Okta Workforce',
                  provider: 'saml_okta',
                  active: true,
                  logoPublicUrl: null,
                  canManage: true,
                },
              ]),
              directories: directoryPage(),
              ssoManage: {
                connections: [
                  {
                    id: 'ent_okta_1',
                    provider: 'saml_okta',
                    name: 'Okta Workforce',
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
      'https://clerk.example.com/v1/sso_connections/ent_okta_1/test',
    );
    await user.click(screen.getByRole('button', { name: 'Refresh results' }));
    await screen.findByText('Passed');
    expect(screen.getByRole('combobox', { name: /Test runs/ })).toBeInTheDocument();
    expect(screen.getByText('ada@acme.com')).toBeInTheDocument();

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
            ssoConnections: ssoPage(),
            directories: directoryPage([
              {
                kind: 'directory',
                id: 'dir_scim_1',
                name: 'Engineering directory',
                provider: 'okta',
                enabled: true,
                paused: false,
                canManage: true,
              },
            ]),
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
                    provider: 'okta',
                    name: 'Engineering directory',
                    endpointUrl: 'https://scim.clerk.example.com/v2/dir_scim_1',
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

    expect(await screen.findByRole('heading', { name: 'Manage Directory Sync connection' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('https://scim.clerk.example.com/v2/dir_scim_1')).toBeInTheDocument();
    expect(screen.queryByText('Test provisioning')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete connection' })).toBeInTheDocument();
    expect(
      screen.queryByText('This token is only shown once, generate a new token if you lose it.'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Generate token' }));
    expect(await screen.findByDisplayValue('scim_rotated_999')).toBeInTheDocument();
    expect(onRotateToken).toHaveBeenCalledWith('dir_scim_1');

    const roleTable = screen.getByRole('table', { name: 'Role mapping' });
    const reorderLeads = within(roleTable).getByRole('button', { name: 'Reorder Engineering Leads' });
    reorderLeads.focus();
    await user.keyboard('{ArrowDown}');

    await user.click(screen.getByRole('switch', { name: 'Sync roles' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(
      'dir_scim_1',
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
      status: 'draft',
      authentication: null,
      canEdit: true,
    });

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            ssoConnections: ssoPage(),
            directories: directoryPage(),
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
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Add' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Domain'), 'Partner.com');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('partner.com')).toBeInTheDocument();
    expect(screen.queryByText('Association unverified')).not.toBeInTheDocument();
    expect(screen.queryByText('Ownership unverified')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Invite automatically' }));
    expect(screen.getByText('Association unverified')).toBeInTheDocument();
    expect(screen.queryByText('Ownership unverified')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Single sign-on (SSO)' }));
    expect(screen.queryByText('Association unverified')).not.toBeInTheDocument();
    expect(screen.getByText('Ownership unverified')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Default' }));
    expect(screen.getByText('Association unverified')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        authKind: 'default',
        emailEnrollmentMode: 'invite_automatically',
        domains: [{ name: 'partner.com', affiliationVerified: false, ownershipVerified: false }],
      }),
      'draft',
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
            ssoConnections: ssoPage([
              {
                kind: 'sso',
                id: 'ent_okta_1',
                name: 'Okta Workforce',
                provider: 'saml_okta',
                active: true,
                logoPublicUrl: null,
                canManage: true,
              },
            ]),
            directories: directoryPage(),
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

    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await user.click(screen.getByRole('button', { name: 'Verify' }));
      const verifyDialog = await screen.findByRole('dialog');
      expect(await within(verifyDialog).findByText('_clerk-ownership.enterprise.io')).toBeInTheDocument();
      expect(within(verifyDialog).getByDisplayValue('clerk-domain-verification=abc123')).toBeInTheDocument();
      expect(within(verifyDialog).queryByRole('button', { name: 'Verify' })).not.toBeInTheDocument();

      await vi.advanceTimersByTimeAsync(10_000);
      expect(onAttemptOwnershipVerification).toHaveBeenCalledWith('enterprise.io');
      expect(await screen.findByText('Ownership verified')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }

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

  it('verifies association and activates a draft email policy in Manage policy', async () => {
    const user = userEvent.setup();
    const existingPolicy: AccessPolicy = {
      id: 'policy_email_1',
      isDefault: false,
      domains: [{ name: 'partner.io', affiliationVerified: false, ownershipVerified: false }],
      enrollmentMode: 'request_access',
      status: 'draft',
      authentication: null,
      canEdit: true,
    };
    const verifiedPolicy: AccessPolicy = {
      ...existingPolicy,
      domains: [{ name: 'partner.io', affiliationVerified: true, ownershipVerified: false }],
    };
    const onPrepareAffiliationVerification = vi.fn().mockResolvedValue(existingPolicy);
    const onAttemptAffiliationVerification = vi.fn().mockResolvedValue(verifiedPolicy);
    const onUpdate = vi
      .fn()
      .mockResolvedValue({ ...verifiedPolicy, enrollmentMode: 'invite_automatically', status: 'active' });

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [existingPolicy], page: 1, pageSize: 10, totalCount: 1 },
            ssoConnections: ssoPage(),
            directories: directoryPage(),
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
    expect(screen.getByText('Verify domain association to activate this policy')).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Inactive' }));
    expect(screen.getByRole('switch', { name: 'Active' })).toBeChecked();
    expect(
      screen.getByText('Verify domain association for all domains before activating this policy.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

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
    expect(
      screen.queryByText('Verify domain association for all domains before activating this policy.'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Invite automatically' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdate).toHaveBeenCalledWith(
      'policy_email_1',
      expect.objectContaining({ emailEnrollmentMode: 'invite_automatically', active: true }),
      'active',
    );
  });

  it('allows deactivating an active email policy in Manage policy', async () => {
    const user = userEvent.setup();
    const activeEmailPolicy: AccessPolicy = {
      id: 'policy_email_active',
      isDefault: false,
      domains: [{ name: 'verified.io', affiliationVerified: true, ownershipVerified: false }],
      enrollmentMode: 'invite_automatically',
      status: 'active',
      authentication: null,
      canEdit: true,
    };
    const onUpdate = vi.fn().mockResolvedValue({ ...activeEmailPolicy, status: 'draft' });

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [activeEmailPolicy, defaultPolicy], page: 1, pageSize: 10, totalCount: 2 },
            draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
            ssoConnections: ssoPage(),
            directories: directoryPage(),
            policyManage: {
              canManageDomains: true,
              canConfigureSso: true,
              canConfigureDirectorySync: true,
              ownedDomains: [],
              onCreate: vi.fn(),
              onUpdate,
              onPrepareOwnershipVerification: vi.fn(),
              onAttemptOwnershipVerification: vi.fn(),
              onPrepareAffiliationVerification: vi.fn(),
              onAttemptAffiliationVerification: vi.fn(),
            },
          }}
        />
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Manage verified.io' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage' }));

    await user.click(screen.getByRole('switch', { name: 'Active' }));
    expect(screen.getByRole('switch', { name: 'Inactive' })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onUpdate).toHaveBeenCalledWith('policy_email_active', expect.objectContaining({ active: false }), 'draft');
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
            ssoConnections: ssoPage([
              {
                kind: 'sso',
                id: 'ent_okta_1',
                name: 'Okta Workforce',
                provider: 'saml_okta',
                active: true,
                logoPublicUrl: null,
                canManage: true,
              },
            ]),
            directories: directoryPage(),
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
              ssoConnections: ssoPage([
                {
                  kind: 'sso',
                  id: 'ent_okta_1',
                  name: 'Okta Workforce',
                  provider: 'saml_okta',
                  active: true,
                  logoPublicUrl: null,
                  canManage: true,
                },
              ]),
              directories: directoryPage(),
              ssoManage: {
                connections: [
                  {
                    id: 'ent_okta_1',
                    provider: 'saml_okta',
                    name: 'Okta Workforce',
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
            ssoConnections: ssoPage([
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
            ]),
            directories: directoryPage(),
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
      const [ssoItems, setSsoItems] = useState<AccessSsoConnection[]>([]);
      return (
        <MosaicProvider>
          <AccessPanelContent
            data={{
              activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
              draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
              ssoConnections: ssoPage(ssoItems),
              directories: directoryPage(),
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
                onCreate: values => {
                  const id = 'ent_created_1';
                  setSsoItems(prev => [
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
    expect(comboboxes[0]).toHaveTextContent('Okta Workforce');
    expect(screen.queryByText('Select a connection')).not.toBeInTheDocument();
  });

  it('automatically selects a newly created Directory Sync added from Add policy', async () => {
    const user = userEvent.setup();

    function Harness() {
      const [directoryItems, setDirectoryItems] = useState<AccessDirectoryConnection[]>([]);
      return (
        <MosaicProvider>
          <AccessPanelContent
            data={{
              activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
              draftPolicies: { items: [], page: 1, pageSize: 10, totalCount: 0 },
              ssoConnections: ssoPage([
                {
                  kind: 'sso',
                  id: 'ent_okta_1',
                  name: 'Okta Workforce',
                  provider: 'saml_okta',
                  active: true,
                  logoPublicUrl: null,
                  canManage: true,
                },
              ]),
              directories: directoryPage(directoryItems),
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
                  setDirectoryItems(prev => [
                    ...prev,
                    {
                      kind: 'directory',
                      id,
                      name: values.name,
                      provider: values.provider,
                      enabled: true,
                      paused: false,
                      canManage: true,
                    },
                  ]);
                  return Promise.resolve({
                    id,
                    provider: values.provider,
                    name: values.name,
                    endpointUrl: 'https://scim.clerk.example.com/v2/dir_created_1',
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

    expect(screen.getByRole('combobox', { name: /^Directory/ })).toHaveTextContent('Okta Workforce');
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
            ssoConnections: ssoPage(),
            directories: directoryPage(),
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
            ssoConnections: ssoPage(),
            directories: directoryPage(),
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
              ssoConnections: ssoPage(),
              directories: directoryPage(),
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
      name: 'Okta Workforce',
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
            ssoConnections: ssoPage(),
            directories: directoryPage(),
            ssoSetup: {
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

    await user.click(screen.getByRole('button', { name: 'Add SSO connection' }));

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

  it('blocks activating a draft SSO policy when its inactive connection is outside the loaded SSO page', async () => {
    const user = userEvent.setup();
    const paginatedDraftPolicy: AccessPolicy = {
      id: 'policy_paginated_draft',
      isDefault: false,
      domains: [{ name: 'paginated.acme.com', affiliationVerified: false, ownershipVerified: true }],
      enrollmentMode: 'sso',
      status: 'draft',
      authentication: {
        connections: [{ id: 'ent_page_2_inactive', name: 'Page 2 Entra', active: false }],
        directories: [],
        provisioning: 'jit',
        connectionRequired: true,
        fallback: null,
      },
      canEdit: true,
    };

    render(
      <MosaicProvider>
        <AccessPanelContent
          data={{
            activePolicies: { items: [defaultPolicy], page: 1, pageSize: 10, totalCount: 1 },
            draftPolicies: { items: [paginatedDraftPolicy], page: 1, pageSize: 10, totalCount: 1 },
            ssoConnections: ssoPage(),
            directories: directoryPage(),
            policyManage: {
              canManageDomains: true,
              canConfigureSso: true,
              canConfigureDirectorySync: true,
              ownedDomains: ['paginated.acme.com'],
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

    await user.click(screen.getByRole('button', { name: 'Manage paginated.acme.com' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage' }));

    expect(
      await screen.findByText('Activate all selected SSO connections before activating this policy.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Inactive' }));
    expect(screen.getByRole('switch', { name: 'Active' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});
