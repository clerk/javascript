'use client';

import type { ReactElement } from 'react';

import { useGoogleOneTapController } from './google-one-tap.controller';
import type { GoogleOneTapModel } from './google-one-tap.model';
import { useGoogleOneTapModel } from './google-one-tap.model';
import type { GoogleOneTapProps } from './google-one-tap.types';

/**
 * Shows Google's One Tap prompt to a signed-out visitor and signs them in, or up, with the Google
 * account they pick. It renders nothing of its own. The prompt shows only when Google One Tap is set
 * up in your app's settings in the Clerk Dashboard. A user who finishes lands on the current page unless a force redirect
 * URL, from these props or Clerk's options, says otherwise. A new user who still has to give
 * something, such as a username or legal consent, is redirected to the sign-up page to finish, and a user who
 * needs another verification step is redirected to the sign-in page.
 *
 * @example
 * ```tsx
 * import { GoogleOneTap } from '@clerk/nextjs/preview';
 *
 * <GoogleOneTap />
 * ```
 */
export function GoogleOneTap({
  signInForceRedirectUrl,
  signUpForceRedirectUrl,
  ...options
}: GoogleOneTapProps = {}): ReactElement | null {
  const model = useGoogleOneTapModel({ signInForceRedirectUrl, signUpForceRedirectUrl });

  return model.status === 'ready' ? (
    <PromptGoogleOneTap
      model={model}
      {...options}
    />
  ) : null;
}

function PromptGoogleOneTap({
  model,
  ...options
}: Omit<GoogleOneTapProps, 'signInForceRedirectUrl' | 'signUpForceRedirectUrl'> & {
  model: Extract<GoogleOneTapModel, { status: 'ready' }>;
}): null {
  useGoogleOneTapController(model, options);
  return null;
}
