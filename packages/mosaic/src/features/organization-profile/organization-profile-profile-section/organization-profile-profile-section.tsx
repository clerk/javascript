import type { ReactNode } from 'react';

import { useOrganizationProfileProfileSectionModel } from './organization-profile-profile-section.model';
import { OrganizationProfileProfileSectionView } from './organization-profile-profile-section.view';

/** Everything `<OrganizationProfileProfileSection />` takes. */
export interface OrganizationProfileProfileSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that there is no active organization. */
  fallback?: ReactNode;
}

/**
 * The active organization's logo, name and slug, with ways to change each one the user may. It
 * reads the organization from Clerk, so it takes no data. It renders `fallback` until Clerk answers,
 * and nothing at all when there is no active organization.
 *
 * @example
 * ```tsx
 * <OrganizationProfileProfileSection />
 * ```
 */
export function OrganizationProfileProfileSection({ fallback }: OrganizationProfileProfileSectionProps) {
  const model = useOrganizationProfileProfileSectionModel();

  if (model.status === 'loading') {
    return fallback ?? null;
  }
  if (model.status === 'hidden') {
    return null;
  }

  const { status, organizationId, ...profile } = model;
  return (
    <OrganizationProfileProfileSectionView
      key={organizationId}
      {...profile}
    />
  );
}
