import type { ReactNode } from 'react';

/** Everything `<OrganizationProfileMembersPanel />` takes. */
export interface OrganizationProfileMembersPanelProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that there is no active organization, or that the user may neither read nor manage its members. */
  fallback?: ReactNode;
}
