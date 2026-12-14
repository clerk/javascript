import type { ReactNode } from 'react';

export interface OrganizationProfileProfileSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk loads if there's no active Organization. */
  fallback?: ReactNode;
}
