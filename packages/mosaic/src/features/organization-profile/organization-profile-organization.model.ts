import { useOrganization } from '@clerk/shared/react';

import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';

export type OrganizationProfileOrganizationModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | { status: 'ready'; organizationId: string };

export function useOrganizationProfileOrganizationModel(): OrganizationProfileOrganizationModel {
  const { isLoaded, organization } = useOrganization();
  const environment = useMosaicEnvironment();
  if (!isLoaded || !environment) {
    return { status: 'loading' };
  }
  if (!organization) {
    return { status: 'hidden' };
  }
  return { status: 'ready', organizationId: organization.id };
}
