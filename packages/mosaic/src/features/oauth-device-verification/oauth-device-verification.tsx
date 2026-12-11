'use client';

import type { ReactElement, ReactNode } from 'react';
import { useMemo } from 'react';

import type { CardElevationProps } from '../../components/card';
import { CardContext } from '../../components/card';
import { useMessages } from '../../localization';
import { useOAuthDeviceVerificationController } from './oauth-device-verification.controller';
import { useOAuthDeviceVerificationModel } from './oauth-device-verification.model';
import type { OAuthDeviceVerificationReadyModel } from './oauth-device-verification.types';
import { OAuthDeviceVerificationView } from './oauth-device-verification.view';

/** Everything `<OAuthDeviceVerification />` takes. */
export interface OAuthDeviceVerificationProps extends CardElevationProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in. */
  fallback?: ReactNode;
}

/**
 * Lets the signed-in user approve or deny a device, such as a TV or a CLI, that asked to sign in to
 * their account with the OAuth device authorization flow. The user enters the code the device shows,
 * or arrives with it in the `user_code` URL parameter, then reviews the application and the scopes it
 * asked for, picks an organization when the application reads organizations, and approves or denies.
 * It renders `fallback` until Clerk loads, and nothing at all when nobody is signed in.
 *
 * @example
 * ```tsx
 * import { OAuthDeviceVerification } from '@clerk/nextjs/preview';
 *
 * <OAuthDeviceVerification />
 * ```
 */
export function OAuthDeviceVerification({
  fallback,
  elevation,
}: OAuthDeviceVerificationProps = {}): ReactElement | null {
  const model = useOAuthDeviceVerificationModel();
  const cardDefaults = useMemo(() => ({ elevation }), [elevation]);

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }
  if (model.status === 'hidden') {
    return null;
  }
  return (
    <CardContext.Provider value={cardDefaults}>
      <ReadyOAuthDeviceVerification model={model} />
    </CardContext.Provider>
  );
}

function ReadyOAuthDeviceVerification({ model }: { model: OAuthDeviceVerificationReadyModel }) {
  const messages = useMessages('oauthDeviceVerification');
  return <OAuthDeviceVerificationView {...useOAuthDeviceVerificationController(model, messages)} />;
}
