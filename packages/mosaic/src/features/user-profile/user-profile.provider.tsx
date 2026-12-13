import { createContext, type ReactNode, useMemo } from 'react';

import type { AdditionalOAuthScopes } from './user-profile-connected-accounts-section/user-profile-connected-accounts-section.model';

export interface UserProfileOptions {
  /**
   * Extra OAuth scopes to request per provider. A connected account missing any of them offers
   * Reconnect to grant them.
   *
   * @example { google: ['https://www.googleapis.com/auth/calendar.readonly'] }
   */
  additionalOAuthScopes?: AdditionalOAuthScopes;
}

export interface UserProfileProviderProps extends UserProfileOptions {
  children: ReactNode;
}

export const UserProfileContext = createContext<UserProfileOptions | null>(null);

export function UserProfileProvider({ additionalOAuthScopes, children }: UserProfileProviderProps) {
  const value = useMemo(() => ({ additionalOAuthScopes }), [additionalOAuthScopes]);
  return <UserProfileContext.Provider value={value}>{children}</UserProfileContext.Provider>;
}
