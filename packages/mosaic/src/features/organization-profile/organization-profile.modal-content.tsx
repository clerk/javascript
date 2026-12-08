import { useOrganization } from '@clerk/shared/react';
import React from 'react';

import { useComponentOpenedTelemetry } from '../../hooks/use-component-opened-telemetry';
import { ProfileContent, withProfileDefaults } from '../profile/profile';
import { customPagesTelemetry } from '../profile/profile.telemetry';
import { useMosaicProfile } from '../profile-pages/use-mosaic-profile';
import type { OrganizationProfileModalContentProps } from './organization-profile.modal.types';

export default function OrganizationProfileModalContent({
  options,
  close,
  path,
  routing,
}: OrganizationProfileModalContentProps): React.ReactElement {
  const { page: _page, ...props } = options ?? {};
  useComponentOpenedTelemetry(
    'OrganizationProfile',
    customPagesTelemetry(withProfileDefaults({ ...props, mode: 'organization' }, useMosaicProfile())),
  );
  const { isLoaded, organization } = useOrganization();
  const inactive = isLoaded && !organization;

  React.useEffect(() => {
    if (inactive) {
      close();
    }
  }, [inactive, close]);

  return (
    <ProfileContent
      {...props}
      mode='organization'
      path={path}
      routing={routing}
    />
  );
}
