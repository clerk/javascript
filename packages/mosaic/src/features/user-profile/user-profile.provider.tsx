import { createContext, type ReactNode } from 'react';

import { useContextProps } from '../../primitives/utils/context';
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

const UserProfileContext = createContext<UserProfileOptions | null>(null);

export function UserProfileProvider({ additionalOAuthScopes, children }: UserProfileProviderProps) {
  return <UserProfileContext.Provider value={{ additionalOAuthScopes }}>{children}</UserProfileContext.Provider>;
}

export function useUserProfileOptions(options: UserProfileOptions): UserProfileOptions {
  return useContextProps(options, UserProfileContext);
}
