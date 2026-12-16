import { useEffect, useState } from 'react';

import type { UserProfileEmailLinkReturn, UserProfileEmailLinkStatus } from './user-profile-email-section.types';

export function useUserProfileEmailLinkStatusController({
  status,
  forget,
}: UserProfileEmailLinkReturn): UserProfileEmailLinkStatus | undefined {
  const [held, setHeld] = useState(status);
  if (status !== undefined && status !== held) {
    setHeld(status);
  }

  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- The status arrives in the URL from an emailed link, outside any event handler here.
    if (status !== undefined) {
      forget();
    }
  }, [status, forget]);

  return held;
}
