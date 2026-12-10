import { useUser } from '@clerk/shared/react';
import React from 'react';

import type { RoutingMode } from '../../routing/use-mosaic-location';
import { profileModalOptions, useMosaicProfile } from '../profile-pages/use-mosaic-profile';
import { useUserProfileEmailLinkStatusController } from '../user-profile/user-profile-email-section/user-profile-email-link-status.controller';
import { useUserProfileEmailLinkReturn } from '../user-profile/user-profile-email-section/user-profile-email-section.model';
import { UserProfileSurface } from './profile';
import type { ProfileModalContentProps, ProfileModalOptions } from './profile.modal.types';

export default function ProfileModalContent({
  options,
  close,
  routing,
  routingKey,
}: ProfileModalContentProps): React.ReactElement {
  const profile = useMosaicProfile();
  return (
    <ModalProfile
      options={options ?? profileModalOptions(profile)}
      close={close}
      routing={routing}
      routingKey={routingKey}
      combined
    />
  );
}

export function ModalProfile({
  options: { page: _page, ...props },
  close,
  routing,
  routingKey,
  combined,
}: {
  options: ProfileModalOptions;
  close: () => void;
  routing: RoutingMode;
  routingKey: string;
  combined: boolean;
}): React.ReactElement {
  const { isLoaded, user } = useUser();
  const emailLinkStatus = useUserProfileEmailLinkStatusController(useUserProfileEmailLinkReturn());
  const signedOut = isLoaded && !user && emailLinkStatus === undefined;

  React.useEffect(() => {
    if (signedOut) {
      close();
    }
  }, [signedOut, close]);

  return (
    <UserProfileSurface
      {...props}
      combined={combined}
      routing={routing}
      routingKey={routingKey}
    />
  );
}
