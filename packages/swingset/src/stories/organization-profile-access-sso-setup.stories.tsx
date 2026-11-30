import { Button } from '@clerk/mosaic/components/button';
import { Text } from '@clerk/mosaic/components/text';
import type { AccessConnection } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access.types';
import { AccessPolicySsoEditDialog } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access-policy-sso-edit.dialog';
import { AccessSsoSetupDialog } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access-sso-setup.view';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

import type { OrganizationProfileAccessFixtureOptions } from './fixtures/organization-profile-access';
import { useOrganizationProfileAccessData } from './fixtures/organization-profile-access';

export { default as __source } from './organization-profile-access-sso-setup.stories?raw';

function SsoSetupDialogHarness({
  buttonLabel = 'Open SSO setup',
  ...options
}: OrganizationProfileAccessFixtureOptions & { buttonLabel?: string }) {
  const data = useOrganizationProfileAccessData(options);
  const [open, setOpen] = useState(false);
  const [lastCompleted, setLastCompleted] = useState('');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.75rem' }}>
      <Button
        variant='outline'
        onClick={() => setOpen(true)}
      >
        {buttonLabel}
      </Button>
      {lastCompleted ? <Text size='sm'>Configured: {lastCompleted}</Text> : null}
      <AccessSsoSetupDialog
        open={open}
        data={data}
        onComplete={(connection: AccessConnection) => {
          setLastCompleted(connection.configuration.name);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}

function PolicySsoEditHarness() {
  const data = useOrganizationProfileAccessData();
  const [open, setOpen] = useState(false);
  const connection = open ? (data.connections.find(item => item.id === 'sso_okta') ?? null) : null;

  return (
    <>
      <Button
        variant='outline'
        onClick={() => setOpen(true)}
      >
        Open SSO quick edit
      </Button>
      <AccessPolicySsoEditDialog
        data={data}
        connection={connection}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

export function Default() {
  return <SsoSetupDialogHarness />;
}

export function NoVerifiedDomains() {
  return (
    <SsoSetupDialogHarness
      buttonLabel='Open SSO setup (no verified domains)'
      noEligibleSsoDomains
    />
  );
}

export function Errors() {
  return (
    <SsoSetupDialogHarness
      buttonLabel='Open SSO setup (with errors)'
      failSave
      failTest
    />
  );
}

export function PolicySsoEdit() {
  return <PolicySsoEditHarness />;
}

export const meta: StoryMeta = {
  group: 'Organization Profile',
  status: 'wip',
  title: 'OrganizationProfileAccessSsoSetup',
  label: 'Access SSO setup',
  navigation: { category: 'Sections' },
  source:
    'packages/mosaic/src/features/organization-profile/organization-profile-access-panel/access-sso-setup.view.tsx',
};
