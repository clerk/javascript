import type { ReactNode } from 'react';

import { useMessages } from '../../../localization';
import { useUserProfileEnterpriseAccountsController } from './user-profile-enterprise-accounts-section.controller';
import type { UserProfileEnterpriseAccountsModel } from './user-profile-enterprise-accounts-section.model';
import { useUserProfileEnterpriseAccountsModel } from './user-profile-enterprise-accounts-section.model';
import { UserProfileEnterpriseAccountsSectionView } from './user-profile-enterprise-accounts-section.view';

/** Everything `<UserProfileEnterpriseAccountsSection />` takes. */
export type UserProfileEnterpriseAccountsSectionProps = {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that the user has no enterprise accounts and none to link. */
  fallback?: ReactNode;
};

/**
 * The enterprise (SSO) accounts linked to the user's account, with a way to link one your app allows.
 * It renders `fallback` until Clerk answers, and nothing at all when nobody is signed in, enterprise
 * SSO is turned off for your app, or the user has no enterprise accounts and none to link.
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
