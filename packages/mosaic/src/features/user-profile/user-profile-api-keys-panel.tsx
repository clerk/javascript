import type { ReactNode } from 'react';

import { Panel } from '../../components/panel';
import { useMessages } from '../../localization';
import { themeProps } from '../../props';
import type { APIKeysPageProps } from '../api-keys/api-keys-table';
import { APIKeysTable } from '../api-keys/api-keys-table';
import { useAPIKeysAccess } from '../api-keys/api-keys-table.model';
import { useUserProfileUserModel } from './user-profile-user.model';

/** Everything `<UserProfileAPIKeysPanel />` takes. */
export interface UserProfileApiKeysPanelProps extends Omit<APIKeysPageProps, 'hide'> {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that user API keys are turned off for your app. */
  fallback?: ReactNode;
}

/**
 * The API keys page of `<UserProfile />` on its own: a titled table of the signed-in user's API keys, with ways to
 * search, create and revoke them. It reads the user from Clerk, so it takes no data. It renders `fallback` until
 * Clerk answers, and nothing at all when nobody is signed in or the instance turns user API keys off.
 *
 * @example
 * ```tsx
 * <UserProfileAPIKeysPanel />
 * ```
 *
 * @example
 * `perPage` sets the page size, and `showDescription` adds a description field to the create form.
 * ```tsx
 * <UserProfileAPIKeysPanel perPage={20} showDescription />
 * ```
 */
export function UserProfileApiKeysPanel({ perPage, showDescription, fallback }: UserProfileApiKeysPanelProps) {
  const model = useUserProfileUserModel();
  const userId = model.status === 'ready' ? model.user.id : undefined;
  const access = useAPIKeysAccess(userId);
  const m = useMessages('userProfile');

  if (model.status === 'loading' || !access.isLoaded) {
    return fallback ?? null;
  }
  if (userId === undefined || !access.isAvailable) {
    return null;
  }

  return (
    <Panel.Root render={<div {...themeProps('user-profile-api-keys-panel')} />}>
      <Panel.Body>
        <Panel.Title>{m.pages.apiKeys}</Panel.Title>
        <APIKeysTable
          subject={userId}
          perPage={perPage}
          showDescription={showDescription}
          fallback={fallback}
        />
      </Panel.Body>
    </Panel.Root>
  );
}
