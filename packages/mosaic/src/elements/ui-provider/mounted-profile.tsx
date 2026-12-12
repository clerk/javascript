'use client';

import type {
  MosaicProfile,
  ProfileOrganizationProps,
  ProfileUserProps,
} from '../../features/profile-pages/use-mosaic-profile';
import type { CustomProfilePage } from '../../features/user-profile/user-profile.types';
import { HostNode } from '../root/host-node';

/** A profile page whose icon and content the host renders into DOM nodes, as clerk-js's `CustomPage` does. */
export type MountedProfilePage = Omit<CustomProfilePage, 'icon' | 'content'> & {
  mount: (el: HTMLDivElement) => void;
  unmount?: (el: HTMLDivElement) => void;
  mountIcon?: (el: HTMLDivElement) => void;
  unmountIcon?: (el: HTMLDivElement) => void;
};

type WithMountedPages<Props> = Omit<Props, 'customPages'> & { customPages?: MountedProfilePage[] };

/** `UIProvider`'s `profile`, with pages the host renders. */
export type MountedProfile = Omit<MosaicProfile, 'userProfileProps' | 'organizationProfileProps'> & {
  userProfileProps?: WithMountedPages<ProfileUserProps>;
  organizationProfileProps?: WithMountedPages<ProfileOrganizationProps>;
};

export function toProfile({ userProfileProps, organizationProfileProps, ...profile }: MountedProfile): MosaicProfile {
  return {
    ...profile,
    userProfileProps: userProfileProps && {
      ...userProfileProps,
      customPages: userProfileProps.customPages?.map(toPage),
    },
    organizationProfileProps: organizationProfileProps && {
      ...organizationProfileProps,
      customPages: organizationProfileProps.customPages?.map(toPage),
    },
  };
}

function toPage({ mount, unmount, mountIcon, unmountIcon, ...page }: MountedProfilePage): CustomProfilePage {
  return {
    ...page,
    icon: mountIcon && (
      <HostNode
        mount={mountIcon}
        unmount={unmountIcon}
      />
    ),
    content: (
      <HostNode
        mount={mount}
        unmount={unmount}
      />
    ),
  };
}
