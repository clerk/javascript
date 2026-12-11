import type { ReactNode } from 'react';

/** Everything `<OrganizationProfileProfileSection />` takes. */
export interface OrganizationProfileProfileSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that there is no active organization. */
  fallback?: ReactNode;
}
