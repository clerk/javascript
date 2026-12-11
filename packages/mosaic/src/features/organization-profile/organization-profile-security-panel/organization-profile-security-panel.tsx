import { useOrganization } from '@clerk/shared/react';
import type { ReactNode } from 'react';

import { useSecurityPanelModel } from './organization-profile-security-panel.model';
import {
  OrganizationProfileSecurityPanelEmptyState,
  OrganizationProfileSecurityPanelView,
} from './organization-profile-security-panel.view';
import type { SecurityCapabilities } from './organization-profile-security-panel-access.model';
import { useSecurityPanelAccessModel } from './organization-profile-security-panel-access.model';
import { SSOBypassSectionSkeleton } from './sso-bypass.skeleton';
import { SSOBypassConnectionsErrorView } from './sso-bypass.view';
import { SSOBypassSection } from './sso-bypass-section';

/** Everything `<OrganizationProfileSecurityPanel />` takes. */
export interface OrganizationProfileSecurityPanelProps {
  /**
   * Rendered while Clerk loads, and while the organization's enterprise connections load. Nothing
   * renders once Clerk answers that there is no active organization, or that the user can't manage
   * the organization's security.
   */
  fallback?: ReactNode;
}

/**
 * The Security page of `<OrganizationProfile />` on its own: the active organization's SSO bypass settings, or an
 * empty state when there are none to show. It reads the organization, its enterprise connections and the user's
 * permissions from Clerk, so it takes no data. It renders `fallback` until Clerk answers, and nothing at all when no
 * organization is active or the user may not configure its security.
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
