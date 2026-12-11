import type { ReactNode } from 'react';

/** Everything `<UserProfileDangerSection />` takes. */
export type UserProfileDangerSectionProps = {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that your app doesn't let users delete their account. */
  fallback?: ReactNode;
};
