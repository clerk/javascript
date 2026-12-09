import type { ReactNode } from 'react';

import type { UserProfileOptions } from '../user-profile.provider';
import { UserProfileProvider } from '../user-profile.provider';
import { useUserProfileConnectedAccountsController } from './user-profile-connected-accounts-section.controller';
import type { UserProfileConnectedAccountsModel } from './user-profile-connected-accounts-section.model';
import { useUserProfileConnectedAccountsModel } from './user-profile-connected-accounts-section.model';
import { UserProfileConnectedAccountsSectionView } from './user-profile-connected-accounts-section.view';

/** Everything `<UserProfileConnectedAccountsSection />` takes. */
export interface UserProfileConnectedAccountsSectionProps extends Pick<UserProfileOptions, 'additionalOAuthScopes'> {
  /** Rendered while Clerk is loading. */
  fallback?: ReactNode;
}

/**
 * The social accounts connected to the user's account, with ways to connect another provider,
 * reconnect and remove them. It reads the user from Clerk, so it takes no data. It renders
 * `fallback` until Clerk answers, and nothing at all when nobody is signed in or the instance
 * enables no social providers.
 *
 * @example
 * ```tsx
 * <UserProfileConnectedAccountsSection />
 * ```
 *
 * @example
 * `additionalOAuthScopes` asks for more access from a provider. A connected account missing any of
 * the scopes offers Reconnect to grant them.
 * ```tsx
 * <UserProfileConnectedAccountsSection additionalOAuthScopes={{ google: ['https://www.googleapis.com/auth/calendar.readonly'] }} />
 * ```
 */
export function UserProfileConnectedAccountsSection({
  additionalOAuthScopes,
  ...props
}: UserProfileConnectedAccountsSectionProps) {
  // Inside `<UserProfile />` the option comes from its provider; a prop given here wins.
  if (additionalOAuthScopes === undefined) {
    return <ConnectedAccountsSection {...props} />;
  }
  return (
    <UserProfileProvider additionalOAuthScopes={additionalOAuthScopes}>
      <ConnectedAccountsSection {...props} />
    </UserProfileProvider>
  );
}

function ConnectedAccountsSection({ fallback }: Pick<UserProfileConnectedAccountsSectionProps, 'fallback'>) {
  const model = useUserProfileConnectedAccountsModel();
  if (model.status === 'loading') {
    return fallback ?? null;
  }
  if (model.status === 'hidden') {
    return null;
  }
  return (
    <ConnectedAccounts
      key={model.userId}
      model={model}
    />
  );
}

function ConnectedAccounts({ model }: { model: Extract<UserProfileConnectedAccountsModel, { status: 'ready' }> }) {
  const controller = useUserProfileConnectedAccountsController({
    accounts: model.accounts,
    availableProviders: model.availableProviders,
    onConnect: model.connect,
    onReconnect: model.reconnect,
    onRemove: model.remove,
    removeReverification: model.removeReverification,
    reconnectReverification: model.reconnectReverification,
    connectReverification: model.connectReverification,
  });

  return <UserProfileConnectedAccountsSectionView {...controller} />;
}
