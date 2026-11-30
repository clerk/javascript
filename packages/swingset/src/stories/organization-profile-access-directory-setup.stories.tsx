import { useAccessDirectorySetupController } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access-directory-setup.controller';
import {
  AccessDirectorySetupFooter,
  AccessDirectorySetupView,
} from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access-directory-setup.view';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

import type { OrganizationProfileAccessFixtureOptions } from './fixtures/organization-profile-access';
import { AccessSubPageFrame, useOrganizationProfileAccessData } from './fixtures/organization-profile-access';

export { default as __source } from './organization-profile-access-directory-setup.stories?raw';

function DirectorySetupScreen({
  options,
  onReset,
}: {
  options: OrganizationProfileAccessFixtureOptions;
  onReset: () => void;
}) {
  const data = useOrganizationProfileAccessData(options);
  const controller = useAccessDirectorySetupController({
    data,
    onComplete: onReset,
    onClose: onReset,
  });

  return (
    <AccessSubPageFrame footer={<AccessDirectorySetupFooter controller={controller} />}>
      <AccessDirectorySetupView controller={controller} />
    </AccessSubPageFrame>
  );
}

function DirectorySetupHarness(options: OrganizationProfileAccessFixtureOptions) {
  const [runKey, setRunKey] = useState(0);
  const reset = () => setRunKey(current => current + 1);

  return (
    <DirectorySetupScreen
      key={runKey}
      options={options}
      onReset={reset}
    />
  );
}

export function Default() {
  return <DirectorySetupHarness />;
}

export function MissingSso() {
  return <DirectorySetupHarness empty />;
}

export function ReadOnlyRoles() {
  return <DirectorySetupHarness canManageDirectoryRoles={false} />;
}

export function Errors() {
  return (
    <DirectorySetupHarness
      failSave
      failTest
    />
  );
}

export const meta: StoryMeta = {
  group: 'Organization Profile',
  status: 'wip',
  title: 'OrganizationProfileAccessDirectorySetup',
  label: 'Access directory setup',
  navigation: { category: 'Sections' },
  source:
    'packages/mosaic/src/features/organization-profile/organization-profile-access-panel/access-directory-setup.view.tsx',
};
