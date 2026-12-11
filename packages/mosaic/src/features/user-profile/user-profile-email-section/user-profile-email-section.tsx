import type { ReactNode } from 'react';

import { useUserProfileEmailSectionController } from './user-profile-email-section.controller';
import { useUserProfileEmailSectionModel } from './user-profile-email-section.model';
import type { ReadyEmailSectionModel } from './user-profile-email-section.types';
import { UserProfileEmailSectionView } from './user-profile-email-section.view';

/** Everything `<UserProfileEmailSection />` takes. */
export interface UserProfileEmailSectionProps {
  /** Rendered while Clerk is loading. */
  fallback?: ReactNode;
}

/**
 * The email addresses on the user's account, with ways to add, verify, set as primary and remove
 * them. It reads the user from Clerk, so it takes no data. It renders `fallback` until Clerk
 * answers, and nothing at all when nobody is signed in or the instance turns email addresses off.
 *
 * @example
 * ```tsx
 * <UserProfileEmailSection />
 * ```
 */
export function UserProfileEmailSection({ fallback = null }: UserProfileEmailSectionProps = {}) {
  const model = useUserProfileEmailSectionModel();

  if (model.status === 'loading') {
    return fallback;
  }
  if (model.status !== 'ready') {
    return null;
  }

  return (
    <Emails
      key={model.userId}
      model={model}
    />
  );
}

function Emails({ model }: { model: ReadyEmailSectionModel }) {
  const controller = useUserProfileEmailSectionController(model);
  return <UserProfileEmailSectionView {...controller} />;
}
