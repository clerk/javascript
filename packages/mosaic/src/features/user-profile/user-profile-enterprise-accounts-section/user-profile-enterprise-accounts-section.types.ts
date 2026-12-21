import type { ReactNode } from 'react';

export interface UserProfileEnterpriseConnection {
  id: string;
  name: string;
  iconUrl?: string;
  monochromeIcon?: boolean;
  connectError?: string;
  isPending?: boolean;
}

export interface UserProfileEnterpriseAccount extends UserProfileEnterpriseConnection {
  emailAddress?: string;
  requiresAction?: boolean;
}

export type EnterpriseAccountActionResult = 'redirecting' | void;

export type UserProfileEnterpriseAccountsSectionProps = {
  /** Rendered while Clerk loads. Nothing renders once Clerk loads if nobody is signed in, or if the user has no enterprise accounts and none to link. */
  fallback?: ReactNode;
};
