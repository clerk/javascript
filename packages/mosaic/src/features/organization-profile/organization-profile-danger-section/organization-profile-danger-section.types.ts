import type { ReactNode } from 'react';

/** Everything `<OrganizationProfileDangerSection />` takes. */
export interface OrganizationProfileDangerSectionProps {
  /**
   * Full URL or path to navigate to after the user leaves or deletes the organization. Falls back to
   * the URL set in your app's settings in the Clerk Dashboard. When neither is set, the page stays where it is.
   */
  afterLeaveOrganizationUrl?: string;
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that there is no active organization. */
  fallback?: ReactNode;
}
