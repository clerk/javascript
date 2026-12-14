import type { ReactNode } from 'react';

export interface OrganizationProfileSecurityPanelProps {
  /**
   * Rendered while Clerk loads, and while the Organization's enterprise connections load. Nothing
   * renders once Clerk loads if there's no active Organization, or if the user can't manage
   * the Organization's security.
   */
  fallback?: ReactNode;
}
