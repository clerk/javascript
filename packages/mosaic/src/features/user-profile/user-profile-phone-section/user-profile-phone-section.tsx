import type { ReactNode } from 'react';

import { useUserProfilePhoneSectionController } from './user-profile-phone-section.controller';
import { useUserProfilePhoneSectionModel } from './user-profile-phone-section.model';
import type { ReadyPhoneSectionModel } from './user-profile-phone-section.types';
import { UserProfilePhoneSectionView } from './user-profile-phone-section.view';

/** Everything `<UserProfilePhoneSection />` takes. */
export interface UserProfilePhoneSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that the user has no phone numbers and can't add one. */
  fallback?: ReactNode;
}

/**
 * The phone numbers on the user's account, with ways to add, verify, set as primary and remove
 * them. It reads the user from Clerk, so it takes no data. It renders `fallback` until Clerk
 * answers, and nothing at all when nobody is signed in, or when the user has no phone numbers and can't add
 * one, such as when phone numbers are turned off for your app.
 *
 * @example
 * ```tsx
 * <UserProfilePhoneSection />
 * ```
 */
export function UserProfilePhoneSection({ fallback = null }: UserProfilePhoneSectionProps = {}) {
  const model = useUserProfilePhoneSectionModel();

  if (model.status === 'loading') {
    return fallback;
  }
  if (model.status !== 'ready') {
    return null;
  }

  return (
    <Phones
      key={model.userId}
      model={model}
    />
  );
}

function Phones({ model }: { model: ReadyPhoneSectionModel }) {
  const controller = useUserProfilePhoneSectionController(model);
  return <UserProfilePhoneSectionView {...controller} />;
}
