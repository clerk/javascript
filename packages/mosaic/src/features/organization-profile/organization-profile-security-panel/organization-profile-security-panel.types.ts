import type { ReactNode } from 'react';

export interface OrganizationProfileSecurityPanelProps {
  /**
   * Rendered while Clerk loads, and while it checks the Organization's enterprise connections for a
   * user who can manage single sign-on (SSO) bypass but can't set up SSO or Directory Sync. Nothing
   * renders after that if there's no active Organization, or if the user can't manage the
   * Organization's security.
   */
  fallback?: ReactNode;
}
