import { createContext, useContext } from 'react';

export interface MosaicExperimental {
  /**
   * Opens Mosaic's own `UserProfile` and `OrganizationProfile` from `UserButton` and
   * `OrganizationSwitcher`, instead of Clerk's profile modals.
   *
   * @default false
   */
  newProfiles?: boolean;
  /**
   * Opens Mosaic's own create organization modal from `OrganizationSwitcher`, instead of Clerk's.
   *
   * @default false
   */
  newCreateOrganization?: boolean;
  /**
   * Opens Mosaic's own invite members modal from `OrganizationSwitcher`, instead of Clerk's.
   *
   * @default false
   */
  newInviteMembers?: boolean;
}

const MosaicExperimentalContext = createContext<MosaicExperimental>({});

export const MosaicExperimentalProvider = MosaicExperimentalContext.Provider;

export function useMosaicExperimental(): MosaicExperimental {
  return useContext(MosaicExperimentalContext);
}
