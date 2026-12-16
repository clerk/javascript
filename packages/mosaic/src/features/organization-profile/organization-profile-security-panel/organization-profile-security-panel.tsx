import { useOrganization } from '@clerk/shared/react';

import { useSecurityPanelModel } from './organization-profile-security-panel.model';
import type { OrganizationProfileSecurityPanelProps } from './organization-profile-security-panel.types';
import {
  OrganizationProfileSecurityPanelEmptyState,
  OrganizationProfileSecurityPanelView,
} from './organization-profile-security-panel.view';
import type { SecurityCapabilities } from './organization-profile-security-panel-access.model';
import { useSecurityPanelAccessModel } from './organization-profile-security-panel-access.model';
import { SSOBypassSectionSkeleton } from './sso-bypass.skeleton';
import { SSOBypassConnectionsErrorView } from './sso-bypass.view';
import { SSOBypassSection } from './sso-bypass-section';

/**
 * The Security page of `<OrganizationProfile />` on its own: the active Organization's single sign-on (SSO) bypass settings, or an
 * empty state when there are none to show. It reads the Organization, its enterprise connections and the user's
 * Permissions from Clerk, so it takes no data. It renders `fallback` until Clerk loads and the user's access is
 * known, and nothing at all when no Organization is active or the user can't manage its security.
 *
 * @example
 * ```tsx
 * <OrganizationProfileSecurityPanel />
 * ```
 */
export function OrganizationProfileSecurityPanel({ fallback }: OrganizationProfileSecurityPanelProps) {
  const access = useSecurityPanelAccessModel();
  const { organization } = useOrganization();
  if (access.status === 'loading') {
    return fallback ?? null;
  }
  if (access.status === 'hidden') {
    return null;
  }
  return (
    <SecurityPanel
      key={organization?.id}
      capabilities={access}
    />
  );
}

function SecurityPanel({ capabilities }: { capabilities: SecurityCapabilities }) {
  const model = useSecurityPanelModel(capabilities);
  return (
    <OrganizationProfileSecurityPanelView>
      {model.isLoading ? (
        <SSOBypassSectionSkeleton />
      ) : model.isConnectionsError ? (
        <SSOBypassConnectionsErrorView
          isRetrying={model.isRetryingConnections}
          onRetry={model.retryConnections}
        />
      ) : model.showSSOBypass ? (
        <SSOBypassSection />
      ) : (
        <OrganizationProfileSecurityPanelEmptyState />
      )}
    </OrganizationProfileSecurityPanelView>
  );
}
