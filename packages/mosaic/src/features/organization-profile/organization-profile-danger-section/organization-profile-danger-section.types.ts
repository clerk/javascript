import type { ReactNode } from 'react';

export interface OrganizationProfileDangerSectionProps {
  /**
   * Full URL or path to navigate to after the user leaves or deletes the Organization. Defaults to
   * the URL set in your app's settings in the Clerk Dashboard. When neither is set, the page stays where it is.
   */
  afterLeaveOrganizationUrl?: string;
  /** Rendered while Clerk loads. Nothing renders once Clerk loads if there's no active Organization. */
  fallback?: ReactNode;
}
