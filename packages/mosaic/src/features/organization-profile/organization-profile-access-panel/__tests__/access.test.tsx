import type {
  DirectorySyncResource,
  DirectorySyncStatusResource,
  EnterpriseConnectionResource,
} from '@clerk/shared/types';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PropsWithChildren } from 'react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../../__tests__/async';
import { Profile } from '../../../../components/profile';
import { MosaicProvider } from '../../../../mosaic-provider';
import { useAccessController } from '../access.controller';
import type { AccessConnection, AccessData, AccessPolicy, ConnectionConfiguration } from '../access.types';
import { attachConnection, canActivatePolicy, canSaveDraftPolicy, newConnection, newPolicy } from '../access.utils';
import { AccessPanel } from '../access.view';
import { connectionParams, toDirectoryTestResult } from '../access-connections.utils';
import { useAccessDirectorySetupController } from '../access-directory-setup.controller';
import { editorPolicyParams } from '../access-policies.model';
import { useAccessSsoSetupController } from '../access-sso-setup.controller';

const wrapper = ({ children }: PropsWithChildren) => <MosaicProvider>{children}</MosaicProvider>;

const connection: AccessConnection = {
  id: 'sso_one',
  kind: 'sso',
  status: 'active',
  signOnUrl: 'https://clerk.example/sso/acs',
  audience: 'https://clerk.example/sso/metadata',
  configuration: {
    ...newConnection(),
    name: 'Engineering',
    metadataUrl: 'https://example.com/metadata',
    domains: ['acme.example'],
  },
};

function createBaseData(overrides: Partial<AccessData> = {}): AccessData {
  return {
    policies: [],
    connections: [],
    roles: [
      { key: 'org:member', name: 'Member' },
      { key: 'org:admin', name: 'Admin' },
      { key: 'org:billing', name: 'Billing' },
    ],
    defaultRoleKey: 'org:member',
    canCreateSso: true,
    canCreateDirectory: true,
    canManageDirectoryRoles: true,
    canEditPolicyAuthentication: true,
    canCreatePolicy: true,
    eligibleSsoDomains: ['example.com'],
    onSavePolicy: vi.fn().mockResolvedValue(undefined),
    onTestSso: () => Promise.resolve({ success: true, email: 'person@example.com' }),
    onTestDirectory: () => Promise.resolve({ success: true, email: 'person@example.com' }),
    onRotateDirectoryToken: () => Promise.resolve('mock-token'),
    onVerifyDomain: () => Promise.resolve(true),
    ...overrides,
  };
}

function AccessTestHost({ initialData }: { initialData?: Partial<AccessData> }) {
  const [connections, setConnections] = useState<AccessConnection[]>(initialData?.connections ?? []);
  const saveConnection = async (kind: AccessConnection['kind'], values: ConnectionConfiguration, id?: string) => {
    const customSave = kind === 'sso' ? initialData?.onSaveSso : initialData?.onSaveDirectory;
    const saved =
      (await customSave?.(values, id)) ??
      ({
        id: id ?? (kind === 'sso' ? 'sso_one' : 'directory_one'),
        kind,
        status: 'inactive',
        signOnUrl: kind === 'sso' ? 'https://clerk.example/sso/acs' : undefined,
        audience: kind === 'sso' ? 'https://clerk.example/sso/metadata' : undefined,
        redirectUri: kind === 'sso' && values.provider === 'oidc' ? 'https://clerk.example/oauth/callback' : undefined,
        configuration: { ...values },
      } satisfies AccessConnection);
    setConnections(current => [...current.filter(item => item.id !== saved.id), saved]);
    return saved;
  };
  const data = createBaseData({
    ...initialData,
    connections,
    onSaveSso: (values, id) => saveConnection('sso', values, id),
    onSaveDirectory: (values, id) => saveConnection('directory', values, id),
    onEnableSso: async id => {
      const custom = initialData?.onEnableSso ? await initialData.onEnableSso(id) : undefined;
      const base = custom ?? connections.find(item => item.id === id) ?? connection;
      const enabled = { ...base, id, status: 'active' as const };
      setConnections(current => [...current.filter(item => item.id !== enabled.id), enabled]);
      return enabled;
    },
    onConfigureDirectory: async (values, id) => {
      const configured =
        (await initialData?.onConfigureDirectory?.(values, id)) ??
        ({
          id: id ?? 'directory_one',
          kind: 'directory',
          status: 'inactive',
          endpointUrl: 'https://clerk.example/scim',
          token: 'scim_secret_initial',
          configuration: { ...values },
        } satisfies AccessConnection);
      setConnections(current => [...current.filter(item => item.id !== configured.id), configured]);
      return configured;
    },
  });

  return (
    <MosaicProvider>
      <Profile.Root
        value='access'
        onValueChange={() => undefined}
      >
        <Profile.Title>Organization</Profile.Title>
        <AccessPanel
          data={data}
          render={(panel, layout = {}) => (
            <Profile.Content footer={layout.contentFooter}>
              <Profile.ContentPanel
                value='access'
                label='Access'
                subPage={layout.subPage ?? null}
                onSubPageChange={layout.onSubPageChange ?? (() => undefined)}
              >
                {panel}
              </Profile.ContentPanel>
            </Profile.Content>
          )}
        />
      </Profile.Root>
    </MosaicProvider>
  );
}

describe('Access validation and policy helpers', () => {
  it('enforces draft and activation requirements cleanly', () => {
    const base = {
      ...newPolicy(),
      authentication: 'sso' as const,
      domains: [{ name: 'example.com', verified: false }],
      ssoConnectionIds: ['sso_one'],
    };
    expect(canSaveDraftPolicy(base, [connection])).toBe(false);
    expect(canActivatePolicy(base, [connection])).toBe(false);

    const verified = { ...base, domains: [{ name: 'example.com', verified: true }] };
    expect(canSaveDraftPolicy(verified, [connection])).toBe(true);
    expect(canActivatePolicy(verified, [connection])).toBe(true);

    expect(canActivatePolicy(verified, [{ ...connection, status: 'inactive' }])).toBe(false);
    expect(canSaveDraftPolicy(verified, [{ ...connection, status: 'inactive' }])).toBe(true);
    expect(canActivatePolicy({ ...verified, enrollment: 'directory' }, [connection])).toBe(false);

    const foreignDirectory: AccessConnection = {
      id: 'dir_other',
      kind: 'directory',
      configuration: { ...newConnection(), name: 'Other Dir', ssoConnectionId: 'sso_other' },
    };
    expect(
      canSaveDraftPolicy({ ...verified, enrollment: 'directory', directoryConnectionId: 'dir_other' }, [
        connection,
        foreignDirectory,
      ]),
    ).toBe(false);
  });

  it('attaches directory parent SSO connection alongside the directory', () => {
    const directory: AccessConnection = {
      id: 'directory_one',
      kind: 'directory',
      configuration: { ...newConnection(), name: 'Dir', ssoConnectionId: 'sso_one' },
    };
    const next = attachConnection(newPolicy(), directory);
    expect(next.directoryConnectionId).toBe('directory_one');
    expect(next.ssoConnectionIds).toEqual(['sso_one']);
  });
});

describe('SSO policy updates', () => {
  const previous = {
    connections: [],
    directories: [
      { id: 'directory_one', name: 'First' },
      { id: 'directory_two', name: 'Second' },
    ],
    connectionRequired: true,
    provisioning: 'directory' as const,
    fallback: null,
  };
  const policy = {
    ...newPolicy(),
    authentication: 'sso' as const,
    enrollment: 'directory' as const,
    directoryConnectionId: 'directory_one',
  };

  it('leaves directory links untouched when another policy field changes', () => {
    const params = editorPolicyParams({ ...policy, status: 'active' }, true, true, previous);
    expect(params?.authentication?.provisioning).toBe('directory');
    expect(params?.authentication?.directoryIds).toBeUndefined();
  });

  it('keeps the other directory links when the visible directory changes', () => {
    const params = editorPolicyParams({ ...policy, directoryConnectionId: 'directory_three' }, true, true, previous);
    expect(params?.authentication?.directoryIds).toEqual(['directory_three', 'directory_two']);
  });

  it('clears directory links when switching to just-in-time provisioning', () => {
    const params = editorPolicyParams({ ...policy, enrollment: 'automatic' }, true, true, previous);
    expect(params?.authentication?.directoryIds).toEqual([]);
  });
});

describe('connectionParams and test mappers', () => {
  it('omits unchanged SAML certificate and sends discoveryUrl null for manual OIDC', async () => {
    const previousSaml = {
      id: 'ent_1',
      name: 'Okta',
      provider: 'saml_okta',
      active: true,
      domains: ['acme.example'],
      organizationId: 'org_1',
      logoPublicUrl: null,
      syncUserAttributes: true,
      disableAdditionalIdentifications: false,
      allowOrganizationAccountLinking: false,
      customAttributes: [],
      oauthConfig: null,
      createdAt: null,
      updatedAt: null,
      __internal_toSnapshot: vi.fn(),
      samlConnection: {
        id: 'saml_1',
        name: 'Okta',
        active: true,
        idpEntityId: 'https://idp.example',
        idpSsoUrl: 'https://idp.example/sso',
        idpCertificate: 'BASE64CERT',
        idpCertificateIssuedAt: 0,
        idpCertificateExpiresAt: 0,
        idpCertificates: [],
        idpMetadataUrl: '',
        idpMetadata: '',
        acsUrl: 'https://clerk.example/acs',
        spEntityId: 'https://clerk.example/sp',
        spMetadataUrl: '',
        allowSubdomains: false,
        allowIdpInitiated: false,
        forceAuthn: false,
      },
    } as unknown as EnterpriseConnectionResource;

    const unchanged = await connectionParams(
      {
        ...newConnection(),
        name: 'Renamed',
        mode: 'manual',
        issuer: 'https://idp.example',
        signOnUrl: 'https://idp.example/sso',
        certificate: 'BASE64CERT',
      },
      previousSaml,
    );
    expect(unchanged).toEqual({ name: 'Renamed' });

    const changedCert = await connectionParams(
      {
        ...newConnection(),
        name: 'Okta',
        mode: 'manual',
        issuer: 'https://idp.example',
        signOnUrl: 'https://idp.example/sso',
        certificate: '-----BEGIN CERTIFICATE-----\nNEW\n-----END CERTIFICATE-----',
      },
      previousSaml,
    );
    expect(changedCert.saml?.idpCertificates).toEqual(['-----BEGIN CERTIFICATE-----\nNEW\n-----END CERTIFICATE-----']);

    const oidcManual = await connectionParams({
      ...newConnection(),
      provider: 'oidc',
      name: 'OIDC',
      mode: 'manual',
      clientId: 'client_1',
      signOnUrl: 'https://idp.example/auth',
      tokenUrl: 'https://idp.example/token',
      userInfoUrl: 'https://idp.example/userinfo',
    });
    expect(oidcManual.oidc?.discoveryUrl).toBeNull();
  });

  it('handles Google pull directory sync status and preserves org role keys', () => {
    const pullDirectory = {
      id: 'dir_google',
      provider: 'google',
      credentialsConfigured: false,
      updatedAt: new Date(1000),
    } as unknown as DirectorySyncResource;

    const unconfigured = toDirectoryTestResult({
      directory: pullDirectory,
      groups: [],
      status: {
        lastSyncedAt: null,
        lastSyncStatus: 'failed',
        lastSyncError: 'Delegation not authorized',
        lastSyncChangedUserCount: null,
      } satisfies DirectorySyncStatusResource,
    });
    expect(unconfigured.pending).toBeUndefined();
    expect(unconfigured.success).toBe(false);
    expect(unconfigured.failureMessage).toBe('Delegation not authorized');

    const settledZeroChanges = toDirectoryTestResult({
      directory: { ...pullDirectory, credentialsConfigured: true },
      groups: [],
      status: {
        lastSyncedAt: new Date(2000),
        lastSyncStatus: 'succeeded',
        lastSyncError: null,
        lastSyncChangedUserCount: 0,
      },
      mappings: [
        {
          id: 'map_1',
          directoryGroupId: 'grp_1',
          directoryGroupDisplayName: 'Eng',
          precedence: 1,
          role: {
            id: 'role_1',
            name: 'Billing',
            key: 'org:billing',
            permissions: [],
            description: '',
            isCreatorEligible: false,
          },
        },
      ],
    });
    expect(settledZeroChanges.pending).toBeUndefined();
    expect(settledZeroChanges.success).toBe(true);
    expect(settledZeroChanges.groupRoles).toEqual({ grp_1: 'org:billing' });
  });
});

describe('Access controller and component flows', () => {
  it('supports SSO setup via radio provider cards, attaches to draft, and keeps catalog on dismiss', async () => {
    const user = userEvent.setup({ delay: null });
    const onSavePolicy = vi.fn().mockResolvedValue(undefined);
    render(<AccessTestHost initialData={{ onSavePolicy }} />);

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    await user.click(screen.getByRole('button', { name: 'Add' }));
    const addDialog = await screen.findByRole('dialog');
    await user.type(within(addDialog).getByRole('textbox', { name: 'Domain' }), 'example.com');
    await user.click(within(addDialog).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('radio', { name: 'Single sign-on' }));
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    const verifyDialog = await screen.findByRole('dialog');
    await user.click(within(verifyDialog).getByRole('button', { name: 'Check verification' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: 'Add connection' }));

    const ssoDialog = await screen.findByRole('dialog');
    await user.click(within(ssoDialog).getByRole('radio', { name: 'OIDC Provider' }));
    expect(within(ssoDialog).getByRole('progressbar')).toHaveTextContent('Step 1 of 3');
    await user.click(within(ssoDialog).getByRole('button', { name: 'Continue' }));
    await within(ssoDialog).findByRole('textbox', { name: 'Name' });
    await user.click(within(ssoDialog).getByRole('button', { name: 'Continue' }));
    await within(ssoDialog).findByText('Add attribute statements');
    await user.click(within(ssoDialog).getByRole('button', { name: 'Continue' }));
    await within(ssoDialog).findByText('Assign users or groups');
    await user.click(within(ssoDialog).getByRole('button', { name: 'Continue' }));

    await within(ssoDialog).findByRole('textbox', { name: 'Client ID' });
    const secretToggle = within(ssoDialog).getByRole('button', { name: 'Show client secret' });
    const secretInput = within(ssoDialog).getByLabelText('Client secret');
    expect(secretInput).toHaveAttribute('type', 'password');
    await user.click(secretToggle);
    expect(secretInput).toHaveAttribute('type', 'text');

    await user.type(within(ssoDialog).getByRole('textbox', { name: 'Client ID' }), 'client_1');
    await user.type(secretInput, 'secret_1');
    await user.type(within(ssoDialog).getByRole('textbox', { name: 'Discovery URL' }), 'https://idp.example/oidc');
    await user.click(within(ssoDialog).getByRole('button', { name: 'Continue' }));

    await within(ssoDialog).findByRole('button', { name: 'Refresh results' });
    await user.click(within(ssoDialog).getByRole('button', { name: 'Refresh results' }));
    await within(ssoDialog).findByText('Test passed');
    await user.click(within(ssoDialog).getByRole('button', { name: 'Save changes' }));
    await within(ssoDialog).findByText('SSO connection saved');
    await user.click(within(ssoDialog).getByRole('button', { name: 'Continue' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onSavePolicy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Save as draft' }));
    await waitFor(() =>
      expect(onSavePolicy).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'draft',
          ssoConnectionIds: ['sso_one'],
        }),
      ),
    );
  }, 20_000);

  it('retains setup form values after failed save and blocks close while saving', () => {
    const save = deferred<AccessConnection>();
    const onSaveSso = vi.fn().mockReturnValue(save.promise);
    const onComplete = vi.fn();
    const onClose = vi.fn();
    const data = createBaseData({ onSaveSso });

    const { result } = renderHook(() => useAccessSsoSetupController({ data, onComplete, onClose }), { wrapper });

    act(() => result.current.onContinue());
    expect(result.current.step).toBe('configure');
    act(() => result.current.onContinue());
    expect(result.current.pending).toBe(true);
    act(() => result.current.onOpenChange(false));
    expect(onClose).not.toHaveBeenCalled();

    act(() => save.reject(new Error('Offline')));
    return waitFor(() => {
      expect(result.current.saveError).toBeTruthy();
      expect(result.current.step).toBe('configure');
      expect(result.current.canContinue).toBe(true);
    });
  });

  it('supports token rotation when re-entering an existing push directory with missing apiKey and localized dynamic roles', async () => {
    const existingPush: AccessConnection = {
      id: 'dir_existing',
      kind: 'directory',
      status: 'inactive',
      endpointUrl: 'https://clerk.example/scim/dir_existing',
      configuration: { ...newConnection(), name: 'Okta Directory', ssoConnectionId: 'sso_one' },
    };
    const onRotateDirectoryToken = vi.fn().mockResolvedValue('rotated_scim_token');
    const onSaveDirectory = vi.fn().mockResolvedValue({ ...existingPush, status: 'active' });
    const data = createBaseData({
      connections: [connection, existingPush],
      onConfigureDirectory: vi.fn().mockResolvedValue(existingPush),
      onRotateDirectoryToken,
      onSaveDirectory,
      onTestDirectory: vi.fn().mockResolvedValue({
        success: true,
        email: 'user@example.com',
        groups: ['grp_1'],
        groupNames: { grp_1: 'Engineering' },
        groupRoles: { grp_1: 'org:billing' },
      }),
    });
    const onComplete = vi.fn();

    const { result } = renderHook(() => useAccessDirectorySetupController({ data, onComplete, onClose: vi.fn() }), {
      wrapper,
    });

    act(() => result.current.onContinue());
    expect(result.current.step).toBe('configure');
    act(() => result.current.onConfigure());
    await waitFor(() => expect(result.current.step).toBe('instructions'));
    expect(result.current.token).toBe('');
    expect(result.current.canRotateToken).toBe(true);
    expect(result.current.canContinue).toBe(true);

    act(() => result.current.onRotateToken?.());
    await waitFor(() => expect(result.current.token).toBe('rotated_scim_token'));
    expect(onRotateDirectoryToken).toHaveBeenCalledWith('dir_existing');

    act(() => result.current.onContinue());
    expect(result.current.step).toBe('attributes');
    act(() => result.current.onContinue());
    expect(result.current.step).toBe('test');
    act(() => result.current.onTest());
    await waitFor(() => expect(result.current.result?.success).toBe(true));

    act(() => result.current.onContinue());
    expect(result.current.step).toBe('roles');
    expect(result.current.defaultRoleLabel).toBe('Member');
    expect(result.current.roles.map(role => role.value)).toEqual(['org:member', 'org:admin', 'org:billing', 'none']);

    act(() => result.current.onContinue());
    await waitFor(() => expect(result.current.step).toBe('saved'));
    act(() => result.current.onContinue());
    expect(onComplete).toHaveBeenCalled();
  });

  it('does not mutate policy status before save succeeds and checks defaultPolicy for duplicates', () => {
    const save = deferred<void>();
    const onSavePolicy = vi.fn().mockReturnValue(save.promise);
    const data = createBaseData({
      defaultPolicy: {
        ...newPolicy(),
        id: 'policy_default',
        domains: [{ name: 'taken.example', verified: true }],
      },
      onSavePolicy,
    });

    const { result } = renderHook(() => useAccessController(data), { wrapper });
    act(() => result.current.onEdit());
    act(() => result.current.policy.form.setValue('domains', [{ name: 'ok.example', verified: true }]));
    act(() => result.current.policy.domains.domainForm.setValue('name', 'taken.example'));
    act(() => result.current.policy.domains.domainForm.submit());
    expect(result.current.policy.domains.domainForm.fields.name.feedback?.message).toBe(
      'This domain already has a policy.',
    );
    expect(result.current.policy.form.values.domains).toEqual([{ name: 'ok.example', verified: true }]);

    act(() => result.current.policy.onActivate());
    expect(result.current.policy.form.values.status).toBe('draft');
    expect(onSavePolicy).toHaveBeenCalledWith(expect.objectContaining({ status: 'active' }));
  });

  it('opens manage directory from the policy editor and returns to the editor on back and save', async () => {
    const user = userEvent.setup({ delay: null });
    const directory: AccessConnection = {
      id: 'dir_one',
      kind: 'directory',
      status: 'active',
      endpointUrl: 'https://clerk.example/scim/dir_one',
      configuration: {
        ...newConnection(),
        name: 'Okta Directory',
        ssoConnectionId: 'sso_one',
        enabled: true,
      },
    };
    const policy: AccessPolicy = {
      ...newPolicy(),
      id: 'pol_1',
      status: 'active',
      domains: [{ name: 'example.com', verified: true }],
      authentication: 'sso',
      ssoConnectionIds: ['sso_one'],
      enrollment: 'directory',
      directoryConnectionId: 'dir_one',
    };
    const onManageDirectory = vi.fn();

    render(
      <AccessTestHost
        initialData={{
          policies: [policy],
          connections: [connection, directory],
          onManageDirectory,
        }}
      />,
    );

    const policyRow = screen.getByText('example.com').closest('tr');
    expect(policyRow).not.toBeNull();
    await user.click(within(policyRow!).getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage' }));

    await screen.findByRole('heading', { name: 'Manage policy' });
    const manageButtons = screen.getAllByRole('button', { name: 'Manage' });
    await user.click(manageButtons[1]);

    await screen.findByRole('heading', { name: 'Manage Directory Sync' });
    expect(onManageDirectory).toHaveBeenCalledWith('sso_one');
    await user.click(screen.getByRole('button', { name: 'Back to Manage policy' }));

    await screen.findByRole('heading', { name: 'Manage policy' });
    expect(onManageDirectory).toHaveBeenLastCalledWith(null);

    await user.click(screen.getAllByRole('button', { name: 'Manage' })[1]);
    await screen.findByRole('heading', { name: 'Manage Directory Sync' });
    await user.click(screen.getByRole('switch', { name: 'Directory Sync' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await screen.findByRole('heading', { name: 'Manage policy' });
  });
});
