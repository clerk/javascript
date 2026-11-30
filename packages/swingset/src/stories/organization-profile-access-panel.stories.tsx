import { Profile } from '@clerk/mosaic/components/profile';
import { AccessPanel } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/access.view';

import type { StoryMeta } from '@/lib/types';

import { useOrganizationProfileAccessData } from './fixtures/organization-profile-access';

export { default as __source } from './organization-profile-access-panel.stories?raw';

function AccessPanelPreview({ empty = false, errors = false }: { empty?: boolean; errors?: boolean }) {
  const data = useOrganizationProfileAccessData({
    empty,
    failSave: errors,
    failTest: errors,
    failVerification: errors,
  });

  return (
    <Profile.Root
      value='access'
      onValueChange={() => undefined}
      elevation='flush'
    >
      <Profile.Title>Access</Profile.Title>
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
  );
}

export function Default() {
  return <AccessPanelPreview />;
}

export function Empty() {
  return <AccessPanelPreview empty />;
}

export function Errors() {
  return <AccessPanelPreview errors />;
}

export const meta: StoryMeta = {
  group: 'Organization Profile',
  status: 'wip',
  title: 'OrganizationProfileAccessPanel',
  label: 'Access panel',
  navigation: { category: 'Panels' },
  source: 'packages/mosaic/src/features/organization-profile/organization-profile-access-panel/access.view.tsx',
};
