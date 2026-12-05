import { createContext } from 'react';

export interface MosaicExperimental {
  /**
   * Opens Mosaic's own `UserProfile` and `OrganizationProfile` from `UserButton` and
   * `OrganizationSwitcher`, instead of Clerk's profile modals.
   *
   * @default false
   */
  newProfiles?: boolean;
}

export const MosaicExperimentalContext = createContext<MosaicExperimental>({});

export const MosaicExperimentalProvider = MosaicExperimentalContext.Provider;
