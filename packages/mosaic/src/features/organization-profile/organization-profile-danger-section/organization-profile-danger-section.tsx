import type { ReactNode } from 'react';

import { useConfirmController } from '../../../blocks/confirm';
import type { OrganizationProfileOptions } from '../organization-profile.provider';
import type { OrganizationProfileDangerSectionModel } from './organization-profile-danger-section.model';
import { useOrganizationProfileDangerSectionModel } from './organization-profile-danger-section.model';
import { OrganizationProfileDangerSectionView } from './organization-profile-danger-section.view';

/** Everything `<OrganizationProfileDangerSection />` takes. */
export interface OrganizationProfileDangerSectionProps extends Pick<
  OrganizationProfileOptions,
  'afterLeaveOrganizationUrl'
> {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that there is no active organization. */
  fallback?: ReactNode;
}

/**
 * The active organization's danger zone: leave the organization, and delete it when the user may and
 * the instance allows it. It reads the organization from Clerk, so it takes no data. It renders
 * `fallback` until Clerk answers, and nothing at all when there is no active organization.
 *
 * @example
 * ```tsx
 * <OrganizationProfileDangerSection />
 * ```
 *
 * @example
 * `afterLeaveOrganizationUrl` is where the user lands after leaving or deleting the organization.
 * ```tsx
 * <OrganizationProfileDangerSection afterLeaveOrganizationUrl='/organizations' />
 * ```
 */
export function OrganizationProfileDangerSection({
  afterLeaveOrganizationUrl,
  fallback,
}: OrganizationProfileDangerSectionProps) {
  const model = useOrganizationProfileDangerSectionModel({ afterLeaveOrganizationUrl });

  if (model.status === 'loading') {
    return fallback ?? null;
  }

  if (model.status === 'hidden') {
    return null;
  }

  return (
    <OrganizationDangerZone
      key={model.organizationId}
      model={model}
    />
  );
}

function OrganizationDangerZone({
  model,
}: {
  model: Extract<OrganizationProfileDangerSectionModel, { status: 'ready' }>;
}) {
  const leave = useConfirmController({ onConfirm: model.leaveOrganization });
  const destroy = useConfirmController({ onConfirm: async () => model.deleteOrganization?.() });

  return (
    <OrganizationProfileDangerSectionView
      name={model.name}
      memberCount={model.memberCount}
      leave={leave}
      destroy={model.deleteOrganization ? destroy : undefined}
    />
  );
}
