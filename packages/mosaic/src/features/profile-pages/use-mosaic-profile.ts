import { createContext, useContext } from 'react';

import type { ProfileModalOptions } from '../profile/profile.modal.types';
import type { UserProfileModalOptions } from '../user-profile/user-profile.modal.types';
import type { MosaicProfile } from './profile-pages.types';

const MosaicProfileContext = createContext<MosaicProfile>({});

export const MosaicProfileProvider = MosaicProfileContext.Provider;

export function useMosaicProfile(): MosaicProfile {
  return useContext(MosaicProfileContext);
}

/** What the user profile modal opens with, whichever path opens it. */
export function userProfileModalOptions({ userProfileProps }: MosaicProfile): UserProfileModalOptions {
  return { ...userProfileProps };
}

/** What the combined profile modal opens with, whichever path opens it. */
export function profileModalOptions({
  userProfileProps,
  organizationProfileProps,
}: MosaicProfile): ProfileModalOptions {
  return { ...userProfileProps, organizationProfileProps };
}
