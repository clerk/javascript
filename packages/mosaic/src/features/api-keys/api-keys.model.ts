import { __internal_useOrganizationBase, useUser } from '@clerk/shared/react';

export type APIKeysModel = { status: 'loading' } | { status: 'hidden' } | { status: 'ready'; subject: string };

/**
 * Whose API keys `<APIKeys />` lists: the active organization's, or the signed-in user's when no organization is
 * active, as the legacy component does.
 */
export function useAPIKeysModel(): APIKeysModel {
  const { isLoaded, user } = useUser();
  // Not `useOrganization`, which shows the enable-organizations prompt in development instances that have them off.
  const organization = __internal_useOrganizationBase();

  if (!isLoaded) {
    return { status: 'loading' };
  }

  if (!user) {
    return { status: 'hidden' };
  }

  if (organization === undefined) {
    return { status: 'loading' };
  }

  return { status: 'ready', subject: organization?.id ?? user.id };
}
