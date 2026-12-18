import { createContext, type ReactNode, useMemo } from 'react';

import type { OrganizationProfileDangerSectionProps } from './organization-profile-danger-section/organization-profile-danger-section.types';

export type OrganizationProfileOptions = Pick<OrganizationProfileDangerSectionProps, 'afterLeaveOrganizationUrl'>;

export interface OrganizationProfileProviderProps extends OrganizationProfileOptions {
  children: ReactNode;
}

export const OrganizationProfileContext = createContext<OrganizationProfileOptions | null>(null);

export function OrganizationProfileProvider({ afterLeaveOrganizationUrl, children }: OrganizationProfileProviderProps) {
  const value = useMemo(() => ({ afterLeaveOrganizationUrl }), [afterLeaveOrganizationUrl]);
  return <OrganizationProfileContext.Provider value={value}>{children}</OrganizationProfileContext.Provider>;
}
