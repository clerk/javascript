import { createContext, type ReactNode, useMemo } from 'react';

export interface OrganizationProfileOptions {
  /**
   * Where the user lands after leaving or deleting the organization.
   *
   * @default the instance's `afterLeaveOrganizationUrl`
   */
  afterLeaveOrganizationUrl?: string;
}

export interface OrganizationProfileProviderProps extends OrganizationProfileOptions {
  children: ReactNode;
}

export const OrganizationProfileContext = createContext<OrganizationProfileOptions | null>(null);

export function OrganizationProfileProvider({ afterLeaveOrganizationUrl, children }: OrganizationProfileProviderProps) {
  const value = useMemo(() => ({ afterLeaveOrganizationUrl }), [afterLeaveOrganizationUrl]);
  return <OrganizationProfileContext.Provider value={value}>{children}</OrganizationProfileContext.Provider>;
}
