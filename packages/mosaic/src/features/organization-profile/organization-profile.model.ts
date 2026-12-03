import { useOrganization } from '@clerk/shared/react';

import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useAPIKeysAccess } from '../api-keys/api-keys-table.model';
import type { OrganizationProfilePageId, OrganizationProfileSearchSections } from './organization-profile.types';
import { useMembersPanelAccessModel } from './organization-profile-members-panel/organization-profile-members-panel.model';
import { useSecurityPanelAccessModel } from './organization-profile-security-panel/organization-profile-security-panel-access.model';

export type OrganizationProfileModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | { status: 'ready'; pages: OrganizationProfilePageId[]; searchSections: OrganizationProfileSearchSections };

export function useOrganizationProfileModel(): OrganizationProfileModel {
  const { isLoaded, organization } = useOrganization();
  const environment = useMosaicEnvironment();
  const membersAccess = useMembersPanelAccessModel();
  const apiKeysAccess = useAPIKeysAccess(organization?.id);
  const securityAccess = useSecurityPanelAccessModel();

  if (!isLoaded || !environment || membersAccess.status === 'loading' || !apiKeysAccess.isLoaded) {
    return { status: 'loading' };
  }
  if (!organization) {
    return { status: 'hidden' };
  }

  const pages: OrganizationProfilePageId[] = ['general'];
  if (membersAccess.status === 'ready') {
    pages.push('members');
  }
  if (securityAccess.status === 'ready') {
    pages.push('security');
  }
  if (apiKeysAccess.isAvailable) {
    pages.push('apiKeys');
  }
  const searchSections: OrganizationProfileSearchSections = {
    general: ['profile', 'danger'],
    security: securityAccess.status === 'ready' && securityAccess.canManageSSOBypass ? ['ssoBypass'] : [],
  };
  return { status: 'ready', pages, searchSections };
}
