import type { OAuthProvider, OAuthScope } from '@clerk/shared/types';
import type { ReactNode, Ref } from 'react';

import type { ConfirmController } from '../../../blocks/confirm';
import type { DialogFocusTarget } from '../../../components/dialog';
import type { ReverificationController } from '../../reverification';

export type ConnectedAccountActionResult = 'redirecting' | void;

export interface ConnectedAccountProviderDisplay {
  provider: string;
  iconId?: string;
  iconUrl?: string;
  monochromeIcon?: boolean;
}

export interface UserProfileConnectionProvider extends ConnectedAccountProviderDisplay {
  id: string;
  connectError?: string;
}

export interface UserProfileConnectedAccount extends ConnectedAccountProviderDisplay {
  id: string;
  identifier?: string;
  status: 'connected' | 'reconnect' | 'error';
  verificationError?: string;
  reconnectError?: string;
}

export interface UserProfileConnectedAccountsSectionViewProps {
  accounts: UserProfileConnectedAccount[];
  sectionRef?: Ref<HTMLDivElement>;
  availableProviders?: UserProfileConnectionProvider[];
  pendingId?: string;
  onConnect?: (id: string) => void;
  onReconnect?: (id: string) => void;
  registerTrigger: (id: string) => Ref<HTMLButtonElement>;
  remove?: ConfirmController<UserProfileConnectedAccount>;
  finalFocus?: DialogFocusTarget;
  reconnectReverification?: ReverificationController;
  reconnectFinalFocus?: DialogFocusTarget;
  connectReverification?: ReverificationController;
  connectFinalFocus?: DialogFocusTarget;
}

export type AdditionalOAuthScopes = Partial<Record<OAuthProvider, OAuthScope[]>>;

/** Everything `<UserProfileConnectedAccountsSection />` takes. */
export interface UserProfileConnectedAccountsSectionProps {
  /**
   * Extra OAuth scopes to request per provider. A connected account missing any of them offers
   * Reconnect to grant them.
   *
   * @example { google: ['https://www.googleapis.com/auth/calendar.readonly'] }
   */
  additionalOAuthScopes?: AdditionalOAuthScopes;
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that your app has no social connections turned on. */
  fallback?: ReactNode;
}
