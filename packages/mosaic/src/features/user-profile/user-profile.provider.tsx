import { createContext, type ReactNode } from 'react';

import type { UserProfileConnectedAccountsSectionProps } from './user-profile-connected-accounts-section/user-profile-connected-accounts-section.types';

export type UserProfileOptions = Pick<UserProfileConnectedAccountsSectionProps, 'additionalOAuthScopes'>;

export interface UserProfileProviderProps extends UserProfileOptions {
  children: ReactNode;
}

export const UserProfileContext = createContext<UserProfileOptions | null>(null);

export function UserProfileProvider({ additionalOAuthScopes, children }: UserProfileProviderProps) {
  return <UserProfileContext.Provider value={{ additionalOAuthScopes }}>{children}</UserProfileContext.Provider>;
}
