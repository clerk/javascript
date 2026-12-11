import { createContext, type ReactNode } from 'react';

import { useContextProps } from '../../primitives/utils/context';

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

const OrganizationProfileContext = createContext<OrganizationProfileOptions | null>(null);

export function OrganizationProfileProvider({ afterLeaveOrganizationUrl, children }: OrganizationProfileProviderProps) {
  return (
    <OrganizationProfileContext.Provider value={{ afterLeaveOrganizationUrl }}>
      {children}
    </OrganizationProfileContext.Provider>
  );
}

export function useOrganizationProfileOptions(options: OrganizationProfileOptions): OrganizationProfileOptions {
  return useContextProps(options, OrganizationProfileContext);
}
