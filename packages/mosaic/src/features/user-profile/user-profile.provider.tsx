import { createContext, type ReactNode, useMemo } from 'react';

import type { UserProfileConnectedAccountsSectionProps } from './user-profile-connected-accounts-section/user-profile-connected-accounts-section.types';

export type UserProfileOptions = Pick<UserProfileConnectedAccountsSectionProps, 'additionalOAuthScopes'>;

export interface UserProfileProviderProps extends UserProfileOptions {
  children: ReactNode;
}

export const UserProfileContext = createContext<UserProfileOptions | null>(null);

export function UserProfileProvider({ additionalOAuthScopes, children }: UserProfileProviderProps) {
  const value = useMemo(() => ({ additionalOAuthScopes }), [additionalOAuthScopes]);
  return <UserProfileContext.Provider value={value}>{children}</UserProfileContext.Provider>;
}
