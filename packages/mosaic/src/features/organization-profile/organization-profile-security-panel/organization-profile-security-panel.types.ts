import type { ReactNode } from 'react';

/** Everything `<OrganizationProfileSecurityPanel />` takes. */
export interface OrganizationProfileSecurityPanelProps {
  /**
   * Rendered while Clerk loads, and while the organization's enterprise connections load. Nothing
   * renders once Clerk answers that there is no active organization, or that the user can't manage
   * the organization's security.
   */
  fallback?: ReactNode;
}
