import type { ReactNode } from 'react';

import { useMessages } from '../../../localization';
import { useUserProfileEnterpriseAccountsController } from './user-profile-enterprise-accounts-section.controller';
import type { UserProfileEnterpriseAccountsModel } from './user-profile-enterprise-accounts-section.model';
import { useUserProfileEnterpriseAccountsModel } from './user-profile-enterprise-accounts-section.model';
import { UserProfileEnterpriseAccountsSectionView } from './user-profile-enterprise-accounts-section.view';

/** Everything `<UserProfileEnterpriseAccountsSection />` takes. */
export type UserProfileEnterpriseAccountsSectionProps = {
  /** Rendered while Clerk is loading. */
  fallback?: ReactNode;
};

/**
 * The enterprise (SSO) accounts linked to the user's account. It reads the user from Clerk, so it
 * takes no data. It renders `fallback` until Clerk answers, and nothing at all when nobody is signed
 * in or the user has no enterprise accounts.
 *
 * @example
 * ```tsx
 * <UserProfileEnterpriseAccountsSection />
 * ```
 */
export function UserProfileEnterpriseAccountsSection({ fallback }: UserProfileEnterpriseAccountsSectionProps) {
  const model = useUserProfileEnterpriseAccountsModel();
  if (model.status === 'loading') {
    return fallback ?? null;
  }
  if (model.status === 'hidden') {
    return null;
  }
  return (
    <EnterpriseAccounts
      key={model.userId}
      model={model}
    />
  );
}

function EnterpriseAccounts({ model }: { model: Extract<UserProfileEnterpriseAccountsModel, { status: 'ready' }> }) {
  const m = useMessages('userProfile').enterpriseAccounts;
  const controller = useUserProfileEnterpriseAccountsController({
    accounts: model.accounts,
    connections: model.connections,
    onConnect: model.connect,
    connectReverification: model.connectReverification,
    errorFallback: m.errors.generic,
  });

  return <UserProfileEnterpriseAccountsSectionView {...controller} />;
}
