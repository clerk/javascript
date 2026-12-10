import type React from 'react';

import { useComponentOpenedTelemetry } from '../../hooks/use-component-opened-telemetry';
import { ModalProfile } from '../profile/profile.modal-content';
import { customPagesTelemetry } from '../profile/profile.telemetry';
import { useMosaicProfile, userProfileModalOptions } from '../profile-pages/use-mosaic-profile';
import type { UserProfileModalContentProps } from './user-profile.modal.types';

export default function UserProfileModalContent({
  options,
  close,
  path,
  routing,
}: UserProfileModalContentProps): React.ReactElement {
  const profile = useMosaicProfile();
  // An opening the routing state caused on its own, a deep link or a return, carries no options;
  // it gets the provider's, the same ones every handle-driven open spreads in.
  const resolved = options ?? userProfileModalOptions(profile);
  useComponentOpenedTelemetry('UserProfile', customPagesTelemetry(resolved));
  return (
    <ModalProfile
      options={resolved}
      close={close}
      path={path}
      routing={routing}
      combined={false}
    />
  );
}
