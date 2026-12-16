import { Panel } from '../../components/panel';
import { useMessages } from '../../localization';
import { themeProps } from '../../props';
import { APIKeysTable } from '../api-keys/api-keys-table';
import { useAPIKeysAccess } from '../api-keys/api-keys-table.model';
import type { OrganizationProfileApiKeysPanelProps } from './organization-profile.types';
import { useOrganizationProfileOrganizationModel } from './organization-profile-organization.model';

/**
 * The API keys page of `<OrganizationProfile />` on its own: a titled table of the active Organization's API keys,
 * with ways to search, create and revoke them. It reads the Organization from Clerk, so it takes no data. It renders
 * `fallback` until Clerk loads, and nothing at all when no Organization is active, your app turns Organization
 * API keys off, or the user can't read or manage the Organization's keys.
 *
 * @example
 * ```tsx
 * <OrganizationProfileAPIKeysPanel />
 * ```
 *
 * @example
 * `perPage` sets the page size, and `showDescription` adds a description field to the create form.
 * ```tsx
 * <OrganizationProfileAPIKeysPanel perPage={20} showDescription />
 * ```
 */
export function OrganizationProfileApiKeysPanel({
  perPage,
  showDescription,
  fallback,
}: OrganizationProfileApiKeysPanelProps) {
  const model = useOrganizationProfileOrganizationModel();
  const organizationId = model.status === 'ready' ? model.organizationId : undefined;
  const access = useAPIKeysAccess(organizationId);
  const m = useMessages('organizationProfile');

  if (model.status === 'loading' || !access.isLoaded) {
    return fallback ?? null;
  }
  if (organizationId === undefined || !access.isAvailable) {
    return null;
  }

  return (
    <Panel.Root render={<div {...themeProps('organization-profile-api-keys-panel')} />}>
      <Panel.Body>
        <Panel.Title>{m.pages.apiKeys}</Panel.Title>
        <APIKeysTable
          subject={organizationId}
          perPage={perPage}
          showDescription={showDescription}
          fallback={fallback}
        />
      </Panel.Body>
    </Panel.Root>
  );
}
