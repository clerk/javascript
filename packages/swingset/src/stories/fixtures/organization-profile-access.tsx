import { Profile } from '@clerk/mosaic/components/profile';
import type {
  AccessData,
  ConnectionConfiguration,
} from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access.types';
import { AccessPanel } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access.view';
import type { RenderProfilePage } from '@clerk/mosaic/features/profile-pages/profile-pages.view';
import { SaveError } from '@clerk/mosaic/utils/errors';
import type { ReactNode } from 'react';
import { useState } from 'react';

import {
  directoryRolesResponse,
  directoryUsersResponse,
  enableSsoResponse,
  googleDirectory,
  initialConnectionResponses,
  initialDirectoryRoles,
  initialPolicyPreview,
  initialPolicyResponse,
  ownershipResponse,
  previewEndpoints,
  previewRoles,
  readConnections,
  rotateDirectoryResponse,
  saveConnectionResponse,
  savePolicyResponse,
  testRunResponse,
  toAccessPolicy,
  upsertResponse,
} from './organization-profile-access-data';

const settle = () => new Promise<void>(resolve => setTimeout(resolve, 500));

export interface OrganizationProfileAccessFixtureOptions {
  empty?: boolean;
  failSave?: boolean;
  failTest?: boolean;
  failVerification?: boolean;
  canEditPolicyAuthentication?: boolean;
  canManageDirectoryRoles?: boolean;
  noEligibleSsoDomains?: boolean;
  includeGoogleDirectory?: boolean;
}

export function useOrganizationProfileAccessData({
  empty = false,
  failSave = false,
  failTest = false,
  failVerification = false,
  canEditPolicyAuthentication = true,
  canManageDirectoryRoles = true,
  noEligibleSsoDomains = false,
  includeGoogleDirectory = false,
}: OrganizationProfileAccessFixtureOptions = {}): AccessData {
  const [policyResponse, setPolicyResponse] = useState(() =>
    empty
      ? { data: initialPolicyResponse.data.filter(policy => policy.default), total_count: 1 }
      : initialPolicyResponse,
  );
  const [policyPreview, setPolicyPreview] = useState(initialPolicyPreview);
  const [connectionResponses, setConnectionResponses] = useState(() =>
    empty
      ? { enterpriseConnections: [], directories: [] }
      : {
          ...initialConnectionResponses,
          directories: includeGoogleDirectory
            ? [...initialConnectionResponses.directories, googleDirectory]
            : initialConnectionResponses.directories,
        },
  );
  const [directoryRoles, setDirectoryRoles] = useState(() =>
    includeGoogleDirectory
      ? {
          ...initialDirectoryRoles,
          [googleDirectory.id]: directoryRolesResponse(googleDirectory.id, {
            groupRoles: { 'Engineering Leads': 'org:admin', Engineering: 'org:member' },
          }),
        }
      : initialDirectoryRoles,
  );

  const connections = readConnections(connectionResponses, directoryRoles);
  const takenDomains = new Set(
    connections.filter(item => item.kind === 'sso').flatMap(item => item.configuration.domains ?? []),
  );
  const eligibleSsoDomains = noEligibleSsoDomains
    ? []
    : [...new Set(['acme-sso.example', 'acmedev.org', 'acme.com'])].filter(domain => !takenDomains.has(domain));
  const saveConnection = async (kind: 'sso' | 'directory', configuration: ConnectionConfiguration, id?: string) => {
    await settle();
    if (failSave) {
      throw new SaveError({ global: { code: 'fixture_error', message: 'The connection could not be saved.' } });
    }
    const connectionId = id ?? crypto.randomUUID();
    const next = saveConnectionResponse(connectionResponses, kind, configuration, connectionId);
    setConnectionResponses(current => saveConnectionResponse(current, kind, configuration, connectionId));
    const roles = directoryRolesResponse(connectionId, configuration);
    if (kind === 'directory') {
      setDirectoryRoles(current => ({ ...current, [connectionId]: roles }));
    }
    const saved = readConnections(next, { ...directoryRoles, [connectionId]: roles }).find(
      item => item.id === connectionId,
    );
    if (!saved) {
      throw new Error('Connection response missing after save');
    }
    return saved;
  };

  const defaultPolicy = policyResponse.data.find(policy => policy.default);

  const data: AccessData = {
    policies: policyResponse.data
      .filter(policy => !policy.default)
      .map(policy => toAccessPolicy(policy, policyPreview[policy.id])),
    defaultPolicy: defaultPolicy && toAccessPolicy(defaultPolicy),
    connections,
    roles: previewRoles,
    defaultRoleKey: 'org:member',
    canCreateSso: true,
    canCreateDirectory: connections.some(
      connection =>
        connection.kind === 'sso' &&
        !connections.some(item => item.kind === 'directory' && item.configuration.ssoConnectionId === connection.id),
    ),
    canManageDirectoryRoles,
    canEditPolicyAuthentication,
    canCreatePolicy: true,
    eligibleSsoDomains,
    onSavePolicy: async policy => {
      await settle();
      if (failSave) {
        throw new SaveError({ global: { code: 'fixture_error', message: 'The policy could not be saved.' } });
      }
      const saved = { ...policy, id: policy.id || crypto.randomUUID() };
      setPolicyResponse(current => {
        const response = savePolicyResponse(
          saved,
          connections,
          current.data.find(item => item.id === saved.id),
        );
        const nextData = upsertResponse(current.data, response);
        return { data: nextData, total_count: nextData.length };
      });
      setPolicyPreview(current => ({
        ...current,
        [saved.id]: {
          ...(saved.status === 'inactive' || (saved.authentication === 'default' && saved.status === 'draft')
            ? { status: saved.status }
            : {}),
          ...(saved.authentication === 'sso' && saved.enrollment !== 'directory' && saved.enrollment !== 'automatic'
            ? { enrollment: saved.enrollment }
            : {}),
        },
      }));
    },
    onSaveSso: (values, id) => saveConnection('sso', values, id),
    onSaveDirectory: (values, id) => saveConnection('directory', values, id),
    onConfigureDirectory: async (configuration, id) => {
      await settle();
      if (failSave) {
        throw new SaveError({ global: { code: 'fixture_error', message: 'The directory could not be configured.' } });
      }
      const connectionId = id ?? crypto.randomUUID();
      const next = saveConnectionResponse(connectionResponses, 'directory', configuration, connectionId);
      setConnectionResponses(current => saveConnectionResponse(current, 'directory', configuration, connectionId));
      const configured = readConnections(next, directoryRoles).find(item => item.id === connectionId);
      if (!configured) {
        throw new Error('Directory response missing after configure');
      }
      return configured;
    },
    onEnableSso: async id => {
      await settle();
      const next = enableSsoResponse(connectionResponses, id);
      setConnectionResponses(current => enableSsoResponse(current, id));
      const enabled = readConnections(next, directoryRoles).find(item => item.id === id);
      if (!enabled) {
        throw new Error('SSO connection missing after enable');
      }
      return enabled;
    },
    onStartSsoTest: async () => {
      await settle();
      return previewEndpoints.testUrl;
    },
    onTestSso: async id => {
      await settle();
      const provider = connections.find(item => item.id === id)?.configuration.provider ?? 'okta';
      const run = testRunResponse(failTest, provider);
      return {
        id: run.id,
        createdAt: run.created_at,
        success: run.status === 'success',
        email: run.parsed_user_info?.email_address,
        firstName: run.parsed_user_info?.first_name,
        lastName: run.parsed_user_info?.last_name,
      };
    },
    onTestDirectory: async () => {
      await settle();
      const user = directoryUsersResponse(failTest).data[0];
      return {
        success: Boolean(user),
        email: user?.identifier,
        firstName: user?.first_name,
        lastName: user?.last_name,
        groups: user ? ['Engineering'] : [],
      };
    },
    onRotateDirectoryToken: async id => {
      await settle();
      return rotateDirectoryResponse(connectionResponses, id).api_key ?? '';
    },
    onPrepareDomain: async name => {
      await settle();
      const ownership = ownershipResponse(name, false);
      return {
        name: ownership.txt_record_name ?? name,
        value: ownership.txt_record_value ?? previewEndpoints.dnsValue,
      };
    },
    onVerifyDomain: async name => {
      await settle();
      return ownershipResponse(name, !failVerification).ownership_verified;
    },
  };

  return data;
}

export function OrganizationProfileAccessFixture({
  render,
  ...options
}: OrganizationProfileAccessFixtureOptions & { render: RenderProfilePage }) {
  const data = useOrganizationProfileAccessData(options);
  return (
    <AccessPanel
      data={data}
      render={render}
    />
  );
}

export function AccessSubPageFrame({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <Profile.Root
      value='access'
      onValueChange={() => undefined}
      elevation='flush'
    >
      <Profile.Title>Access</Profile.Title>
      <Profile.Content footer={footer}>
        <Profile.ContentPanel
          value='access'
          label='Access'
          subPage={null}
          onSubPageChange={() => undefined}
        >
          {children}
        </Profile.ContentPanel>
      </Profile.Content>
    </Profile.Root>
  );
}
