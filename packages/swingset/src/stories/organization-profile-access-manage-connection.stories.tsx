import { SubmitButton } from '@clerk/mosaic/components/button';
import type {
  AccessConnection,
  AccessManageConnectionData,
} from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access.types';
import { useAccessManageConnectionController } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access-manage-connection.controller';
import { AccessManageConnectionView } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access-manage-connection.view';
import { useMessages } from '@clerk/mosaic/localization';

import type { StoryMeta } from '@/lib/types';

import type { OrganizationProfileAccessFixtureOptions } from './fixtures/organization-profile-access';
import { AccessSubPageFrame, useOrganizationProfileAccessData } from './fixtures/organization-profile-access';

export { default as __source } from './organization-profile-access-manage-connection.stories?raw';

function ManageConnectionScreen({
  data,
  connection,
}: {
  data: AccessManageConnectionData;
  connection: AccessConnection;
}) {
  const m = useMessages('organizationProfile').access;
  const controller = useAccessManageConnectionController({
    data,
    connection,
    onClose: () => undefined,
  });

  return (
    <AccessSubPageFrame
      footer={
        <SubmitButton
          form={controller.form.id}
          isPending={controller.form.isSubmitting}
          disabled={!controller.form.isDirty || !controller.form.canSubmit || controller.pending}
        >
          {m.saveConnection}
        </SubmitButton>
      }
    >
      <AccessManageConnectionView controller={controller} />
    </AccessSubPageFrame>
  );
}

function ManageConnectionHarness({
  connectionId,
  ...options
}: OrganizationProfileAccessFixtureOptions & { connectionId: string }) {
  const data = useOrganizationProfileAccessData(options);
  const connection = data.connections.find(item => item.id === connectionId);
  if (!connection) {
    return null;
  }

  return (
    <ManageConnectionScreen
      data={data}
      connection={connection}
    />
  );
}

export function SsoActive() {
  return <ManageConnectionHarness connectionId='sso_okta' />;
}

export function SsoInactive() {
  return <ManageConnectionHarness connectionId='sso_entra' />;
}

export function DirectoryScim() {
  return <ManageConnectionHarness connectionId='directory_okta' />;
}

export function DirectoryGoogle() {
  return (
    <ManageConnectionHarness
      connectionId='directory_google'
      includeGoogleDirectory
    />
  );
}

export function ReadOnlyDirectoryRoles() {
  return (
    <ManageConnectionHarness
      connectionId='directory_okta'
      canManageDirectoryRoles={false}
    />
  );
}

export function Errors() {
  return (
    <ManageConnectionHarness
      connectionId='directory_okta'
      failSave
      failTest
    />
  );
}

export const meta: StoryMeta = {
  group: 'Organization Profile',
  status: 'wip',
  title: 'OrganizationProfileAccessManageConnection',
  label: 'Access manage connection',
  navigation: { category: 'Sections' },
  source:
    'packages/mosaic/src/features/organization-profile/organization-profile-access-panel/access-manage-connection.view.tsx',
};
