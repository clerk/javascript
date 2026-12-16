import { useConfirmController } from '../../../blocks/confirm';
import type { OrganizationProfileDangerSectionModel } from './organization-profile-danger-section.model';
import { useOrganizationProfileDangerSectionModel } from './organization-profile-danger-section.model';
import type { OrganizationProfileDangerSectionProps } from './organization-profile-danger-section.types';
import { OrganizationProfileDangerSectionView } from './organization-profile-danger-section.view';

/**
 * The active Organization's danger zone: leave the Organization, and delete it when the user can and
 * your app allows it. It reads the Organization from Clerk, so it takes no data. It renders
 * `fallback` until Clerk loads, and nothing at all when there's no active Organization.
 *
 * @example
 * ```tsx
 * <OrganizationProfileDangerSection />
 * ```
 *
 * @example
 * `afterLeaveOrganizationUrl` is where the user lands after leaving or deleting the Organization.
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
