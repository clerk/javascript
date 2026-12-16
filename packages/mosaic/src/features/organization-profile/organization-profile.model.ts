import { useOrganization } from '@clerk/shared/react';

import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useAPIKeysAccess } from '../api-keys/api-keys-table.model';
import type { OrganizationProfilePageId } from './organization-profile.types';
import { useAgentsPanelAccessModel } from './organization-profile-agents-panel/organization-profile-agents-panel.model';
import { useMembersPanelAccessModel } from './organization-profile-members-panel/organization-profile-members-panel.model';
import { useSecurityPanelAccessModel } from './organization-profile-security-panel/organization-profile-security-panel-access.model';

export type OrganizationProfileModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | { status: 'ready'; pages: OrganizationProfilePageId[] };

export function useOrganizationProfileModel(): OrganizationProfileModel {
  const { isLoaded, organization } = useOrganization();
  const environment = useMosaicEnvironment();
  const membersAccess = useMembersPanelAccessModel();
  const agentsAccess = useAgentsPanelAccessModel();
  const apiKeysAccess = useAPIKeysAccess(organization?.id);
  const securityAccess = useSecurityPanelAccessModel();

  if (
    !isLoaded ||
    !environment ||
    membersAccess.status === 'loading' ||
    agentsAccess.status === 'loading' ||
    !apiKeysAccess.isLoaded
  ) {
    return { status: 'loading' };
  }
  if (!organization) {
    return { status: 'hidden' };
  }

  const pages: OrganizationProfilePageId[] = ['general'];
  if (membersAccess.status === 'ready') {
    pages.push('members');
  }
  if (agentsAccess.status === 'ready') {
    pages.push('agents');
  }
  if (securityAccess.status === 'ready') {
    pages.push('security');
  }
  if (apiKeysAccess.isAvailable) {
    pages.push('apiKeys');
  }
  return { status: 'ready', pages };
}
