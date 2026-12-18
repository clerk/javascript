import type { ReactNode } from 'react';

export type UserProfileDangerSectionProps = {
  /** Rendered while Clerk loads. Nothing renders once Clerk loads if nobody is signed in, or if your app doesn't let users delete their account. */
  fallback?: ReactNode;
};
