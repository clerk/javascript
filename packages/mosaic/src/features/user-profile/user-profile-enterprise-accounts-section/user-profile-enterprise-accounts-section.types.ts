import type { ReactNode } from 'react';

export interface UserProfileEnterpriseConnection {
  id: string;
  name: string;
  iconUrl?: string;
  monochromeIcon?: boolean;
  connectError?: string;
}

export interface UserProfileEnterpriseAccount extends UserProfileEnterpriseConnection {
  emailAddress?: string;
  requiresAction?: boolean;
}

export type EnterpriseAccountActionResult = 'redirecting' | void;

/** Everything `<UserProfileEnterpriseAccountsSection />` takes. */
export type UserProfileEnterpriseAccountsSectionProps = {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that the user has no enterprise accounts and none to link. */
  fallback?: ReactNode;
};
