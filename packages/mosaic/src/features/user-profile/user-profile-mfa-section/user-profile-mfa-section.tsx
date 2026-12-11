import { type ReactNode, useRef } from 'react';

import { UserProfileAddMfaDialog } from './user-profile-add-mfa.dialog';
import { useUserProfileMfaController } from './user-profile-mfa-section.controller';
import { useUserProfileMfaModel } from './user-profile-mfa-section.model';
import type { UserProfileMfaModel } from './user-profile-mfa-section.types';
import { UserProfileMfaSectionView } from './user-profile-mfa-section.view';
import { UserProfileMfaSetupView } from './user-profile-mfa-setup.view';

/** Everything `<UserProfileMFASection />` takes. */
export interface UserProfileMfaSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that your app allows neither SMS codes nor an authenticator app. */
  fallback?: ReactNode;
}

/**
 * The user's second factors (authenticator app, SMS codes and backup codes), with ways to add and
 * remove them. It reads the user from Clerk, so it takes no data. It renders `fallback` until Clerk
 * answers, and nothing at all when nobody is signed in or your app allows neither SMS codes nor an
 * authenticator app.
 *
 * @example
 * ```tsx
 * <UserProfileMFASection />
 * ```
 */
export function UserProfileMfaSection(props: UserProfileMfaSectionProps = {}) {
  const model = useUserProfileMfaModel();
  return mfaSectionNode(model, props.fallback);
}

export function mfaSectionNode(model: UserProfileMfaModel, fallback: ReactNode = null): ReactNode {
  if (model.status === 'loading') {
    return fallback ?? null;
  }
  if (model.status === 'hidden') {
    return null;
  }
  return (
    <MfaEditor
      key={`${model.userId}:${model.sessionId}`}
      model={model}
    />
  );
}

function MfaEditor({ model }: { model: Extract<UserProfileMfaModel, { status: 'ready' }> }) {
  const controller = useUserProfileMfaController(model);
  const initialFocusRef = useRef<HTMLElement>(null);
  return (
    <UserProfileMfaSectionView
      {...controller.sectionProps}
      addControl={
        controller.showAddControl ? (
          <UserProfileAddMfaDialog
            open={controller.dialogOpen}
            disabled={controller.isPending}
            onOpenChange={controller.onDialogOpenChange}
            hideTrigger={!controller.showAddTrigger}
            reverifying={controller.reverifying}
            showCloseButton={controller.showCloseButton}
            initialFocus={
              controller.reverifying && controller.setupProps.reverification.status !== 'error'
                ? initialFocusRef
                : undefined
            }
          >
            <UserProfileMfaSetupView
              {...controller.setupProps}
              initialFocusRef={initialFocusRef}
              onReverificationClose={() => controller.onDialogOpenChange(false)}
            />
          </UserProfileAddMfaDialog>
        ) : undefined
      }
    />
  );
}
