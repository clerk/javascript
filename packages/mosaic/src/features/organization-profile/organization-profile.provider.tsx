import { createContext, type ReactNode } from 'react';

import type { OrganizationProfileDangerSectionProps } from './organization-profile-danger-section/organization-profile-danger-section.types';

export type OrganizationProfileOptions = Pick<OrganizationProfileDangerSectionProps, 'afterLeaveOrganizationUrl'>;

export interface OrganizationProfileProviderProps extends OrganizationProfileOptions {
  children: ReactNode;
}

export const OrganizationProfileContext = createContext<OrganizationProfileOptions | null>(null);

export function OrganizationProfileProvider({ afterLeaveOrganizationUrl, children }: OrganizationProfileProviderProps) {
  return (
    <OrganizationProfileContext.Provider value={{ afterLeaveOrganizationUrl }}>
      {children}
    </OrganizationProfileContext.Provider>
  );
}
