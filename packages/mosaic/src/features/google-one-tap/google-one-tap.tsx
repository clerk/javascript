'use client';

import type { GoogleOneTapProps as ClerkGoogleOneTapProps } from '@clerk/shared/types';
import type { ReactElement } from 'react';

import { useComponentOpenedTelemetry } from '../../hooks/use-component-opened-telemetry';
import { useGoogleOneTapController } from './google-one-tap.controller';
import type { GoogleOneTapModel } from './google-one-tap.model';
import { useGoogleOneTapModel } from './google-one-tap.model';
import { googleOneTapTelemetry } from './google-one-tap.telemetry';

/** Everything `<GoogleOneTap />` takes: how Google shows the prompt, and where the user lands after it. */
export type GoogleOneTapProps = Omit<ClerkGoogleOneTapProps, 'appearance'>;

/**
 * Shows Google's One Tap prompt to a signed-out visitor and signs them in, or up, with the Google
 * account they pick. It renders nothing of its own. The prompt shows only when the instance has
 * Google One Tap configured. A user who finishes lands on the current page unless a force redirect
 * URL, from these props or Clerk's options, says otherwise. A new user who still owes the sign-up
 * something, such as a username or legal consent, goes to the sign-up page to finish, and a user who
 * needs another factor goes to the sign-in page.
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
  useComponentOpenedTelemetry('GoogleOneTap', googleOneTapTelemetry(options));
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
