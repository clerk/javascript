import { createContext, type ReactNode } from 'react';

export interface OrganizationProfileOptions {
  /**
   * Full URL or path to navigate to after the user leaves or deletes the organization. Falls back to
   * the URL set in your app's settings in the Clerk Dashboard. When neither is set, the page stays where it is.
   */
  afterLeaveOrganizationUrl?: string;
}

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
