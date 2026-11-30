import type {
  AccessConnection,
  ConnectionKind,
} from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access.types';
import { AccessDomainsView } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access-domains.view';
import { useAccessPolicyController } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access-policy.controller';
import {
  AccessPolicyFooter,
  AccessPolicyView,
} from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access-policy.view';
import { AccessPolicySsoEditDialog } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access-policy-sso-edit.dialog';
import { AccessSsoSetupDialog } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access-sso-setup.view';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

import type { OrganizationProfileAccessFixtureOptions } from './fixtures/organization-profile-access';
import { AccessSubPageFrame, useOrganizationProfileAccessData } from './fixtures/organization-profile-access';

export { default as __source } from './organization-profile-access-policy-editor.stories?raw';

function AccessPolicyEditorHarness({
  policyId,
  ...options
}: OrganizationProfileAccessFixtureOptions & { policyId?: string }) {
  const data = useOrganizationProfileAccessData(options);
  const [ssoSetupOpen, setSsoSetupOpen] = useState(false);
  const [editedSsoId, setEditedSsoId] = useState<string | null>(null);

  const initialValues = policyId ? data.policies.find(item => item.id === policyId) : undefined;
  const policy = useAccessPolicyController({
    data,
    initialValues,
    onSaved: () => undefined,
  });

  const editedSso = editedSsoId
    ? (data.connections.find(item => item.id === editedSsoId && item.kind === 'sso') ?? null)
    : null;

  const controller = {
    data,
    policy,
    onSetup: (kind: ConnectionKind) => {
      if (kind === 'sso' && data.canCreateSso !== false) {
        setSsoSetupOpen(true);
      }
    },
    onManage: (id: string) => {
      const connection = data.connections.find(item => item.id === id);
      if (connection?.kind === 'sso' && connection.canManage !== false) {
        setEditedSsoId(id);
      }
    },
  };

  return (
    <AccessSubPageFrame footer={<AccessPolicyFooter policy={policy} />}>
      <AccessPolicyView controller={controller} />
      <AccessDomainsView domains={policy.domains} />
      <AccessPolicySsoEditDialog
        data={data}
        connection={editedSso}
        onClose={() => setEditedSsoId(null)}
      />
      <AccessSsoSetupDialog
        open={ssoSetupOpen}
        data={data}
        onComplete={(connection: AccessConnection) => {
          policy.attachCompletedConnection(connection);
          setSsoSetupOpen(false);
        }}
        onClose={() => setSsoSetupOpen(false)}
      />
    </AccessSubPageFrame>
  );
}

export function Default() {
  return <AccessPolicyEditorHarness policyId='policy_active' />;
}

export function DefaultAuthentication() {
  return <AccessPolicyEditorHarness policyId='policy_draft' />;
}

export function NewPolicy() {
  return <AccessPolicyEditorHarness />;
}

export function ReadOnlyAuthentication() {
  return (
    <AccessPolicyEditorHarness
      policyId='policy_active'
      canEditPolicyAuthentication={false}
    />
  );
}

export function Errors() {
  return (
    <AccessPolicyEditorHarness
      policyId='policy_active'
      failSave
      failVerification
    />
  );
}

export const meta: StoryMeta = {
  group: 'Organization Profile',
  status: 'wip',
  title: 'OrganizationProfileAccessPolicyEditor',
  label: 'Access policy editor',
  navigation: { category: 'Sections' },
  source: 'packages/mosaic/src/features/organization-profile/organization-profile-access-panel/access-policy.view.tsx',
};
