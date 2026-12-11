import { createContext, type ReactNode } from 'react';

import { useContextProps } from '../../utils/context';
import type { OrganizationProfileDangerSectionProps } from './organization-profile-danger-section/organization-profile-danger-section.types';

export type OrganizationProfileOptions = Pick<OrganizationProfileDangerSectionProps, 'afterLeaveOrganizationUrl'>;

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
