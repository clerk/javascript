import { useOrganization } from '@clerk/shared/react';
import React from 'react';

import { useComponentOpenedTelemetry } from '../../hooks/use-component-opened-telemetry';
import { ProfileContent } from '../profile/profile';
import type { OrganizationProfileModalContentProps } from './organization-profile.modal.types';

export default function OrganizationProfileModalContent({
  options,
  close,
  path,
  routing,
}: OrganizationProfileModalContentProps): React.ReactElement {
  useComponentOpenedTelemetry('OrganizationProfile');
  const { isLoaded, organization } = useOrganization();
  const inactive = isLoaded && !organization;

  React.useEffect(() => {
    if (inactive) {
      close();
    }
  }, [inactive, close]);

  const { page: _page, ...props } = options ?? {};
  return (
    <ProfileContent
      {...props}
      mode='organization'
      path={path}
      routing={routing}
    />
  );
}
