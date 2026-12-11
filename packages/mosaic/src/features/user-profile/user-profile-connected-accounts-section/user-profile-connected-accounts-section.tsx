import { useUserProfileConnectedAccountsController } from './user-profile-connected-accounts-section.controller';
import type { UserProfileConnectedAccountsModel } from './user-profile-connected-accounts-section.model';
import { useUserProfileConnectedAccountsModel } from './user-profile-connected-accounts-section.model';
import type { UserProfileConnectedAccountsSectionProps } from './user-profile-connected-accounts-section.types';
import { UserProfileConnectedAccountsSectionView } from './user-profile-connected-accounts-section.view';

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
  fallback,
}: UserProfileConnectedAccountsSectionProps) {
  const model = useUserProfileConnectedAccountsModel({ additionalOAuthScopes });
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
