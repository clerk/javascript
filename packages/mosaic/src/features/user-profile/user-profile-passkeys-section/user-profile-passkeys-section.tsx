import type { ReactNode } from 'react';

import { useUserProfilePasskeysSectionController } from './user-profile-passkeys-section.controller';
import type { UserProfilePasskeysModel } from './user-profile-passkeys-section.model';
import { useUserProfilePasskeysModel } from './user-profile-passkeys-section.model';
import { UserProfilePasskeysSectionView } from './user-profile-passkeys-section.view';

/** Everything `<UserProfilePasskeysSection />` takes. */
export interface UserProfilePasskeysSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that the user can't use passkeys. */
  fallback?: ReactNode;
}

/**
 * The user's passkeys, with ways to add, rename and remove them. It reads the user from Clerk, so it
 * takes no data. It renders `fallback` until Clerk answers, and nothing at all when nobody is signed
 * in, passkeys are turned off for your app, or the user can't add passkeys.
 *
 * @example
 * ```tsx
 * <UserProfilePasskeysSection />
 * ```
 */
export function UserProfilePasskeysSection(props: UserProfilePasskeysSectionProps = {}) {
  const model = useUserProfilePasskeysModel();
  return passkeysSectionNode(model, props.fallback);
}

export function passkeysSectionNode(model: UserProfilePasskeysModel, fallback: ReactNode = null): ReactNode {
  if (model.status === 'loading') {
    return fallback || null;
  }
  if (model.status === 'hidden') {
    return null;
  }
  return (
    <PasskeysEditor
      key={`passkeys:${model.userId}:${model.sessionId}`}
      model={model}
    />
  );
}

function PasskeysEditor({ model }: { model: Extract<UserProfilePasskeysModel, { status: 'ready' }> }) {
  const controller = useUserProfilePasskeysSectionController(model);
  return <UserProfilePasskeysSectionView {...controller} />;
}
