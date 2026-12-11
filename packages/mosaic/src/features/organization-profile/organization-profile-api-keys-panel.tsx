import type { ReactNode } from 'react';

import { Panel } from '../../components/panel';
import { useMessages } from '../../localization';
import { themeProps } from '../../props';
import type { APIKeysPageProps } from '../api-keys/api-keys-table';
import { APIKeysTable } from '../api-keys/api-keys-table';
import { useAPIKeysAccess } from '../api-keys/api-keys-table.model';
import { useOrganizationProfileOrganizationModel } from './organization-profile-organization.model';

/** Everything `<OrganizationProfileAPIKeysPanel />` takes. */
export interface OrganizationProfileApiKeysPanelProps extends Omit<APIKeysPageProps, 'hide'> {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that there is no active organization, that organization API keys are turned off for your app, or that the user may neither read nor manage the organization's keys. */
  fallback?: ReactNode;
}

/**
 * The API keys page of `<OrganizationProfile />` on its own: a titled table of the active organization's API keys,
 * with ways to search, create and revoke them. It reads the organization from Clerk, so it takes no data. It renders
 * `fallback` until Clerk answers, and nothing at all when no organization is active, the instance turns organization
 * API keys off, or the user can't read the organization's keys.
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
