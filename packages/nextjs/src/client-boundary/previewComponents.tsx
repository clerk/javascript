'use client';

import type { SignUpProps as MosaicSignUpProps } from '@clerk/mosaic/ui';
import { SignUp as BaseSignUp } from '@clerk/mosaic/ui';
import { useRoutingProps } from '@clerk/react/internal';
import React from 'react';

import { useEnforceCatchAllRoute } from './hooks/useEnforceCatchAllRoute';

/**
 * Everything `<SignUp />` takes: where its screens live, what the form starts with, what the new user carries, and
 * where the user goes next.
 */
export interface SignUpProps extends Omit<MosaicSignUpProps, 'routing' | 'path' | 'routingKey'> {
  /**
   * Where the sign-up keeps the screen that is open. `path` puts it in the URL's pathname, and it is the only mode
   * for now. Path routing supports the App Router without a `basePath`. The Pages Router and a `basePath` aren't
   * supported yet.
   *
   * @default 'path'
   */
  routing?: 'path';
  /**
   * The path of the page the sign-up is on, such as `/sign-up`. Its steps are added after it, as in
   * `/sign-up/verify-email-address`, so this tells Clerk which part of the URL is yours and which part is the step.
   * Required with path routing.
   */
  path: string;
}

/**
 * A card that creates an account: the instance's fields, its social and enterprise connections and wallets, then
 * each verification the sign-up needs, and the session tasks after it. It renders `fallback` until Clerk answers. An
 * invitation or ticket in the URL's `__clerk_ticket` or `__clerk_invitation_token` param starts the sign-up from it.
 *
 * Each screen goes in the URL under `path`, so mount it on a catch-all route at that path, inside `<UIProvider>`.
 *
 * The preview has no `SignIn` yet, so keep `<SignIn />` from `@clerk/nextjs`. When a new user picks a social provider
 * on `<SignIn />` or Google One Tap and the instance still needs something from them, such as legal consent or a
 * username, `<SignUp />` opens on the screen that asks for it. While the existing Clerk UI is loaded, a Protect
 * challenge during sign-up shows in its modal.
 *
 * @example
 * ```tsx
 * // app/sign-up/[[...sign-up]]/page.tsx
 * 'use client';
 *
 * import { SignUp, UIProvider } from '@clerk/nextjs/preview';
 *
 * export default function Page() {
 *   return (
 *     <UIProvider>
 *       <SignUp path='/sign-up' />
 *     </UIProvider>
 *   );
 * }
 * ```
 *
 * @example
 * `forceRedirectUrl` is where a finished sign-up lands, over `redirect_url` in the query. `signInFallbackRedirectUrl`
 * is where it lands when the account already exists and the user signs in instead. `signInUrl` is where the Sign in
 * link goes.
 *
 * ```tsx
 * <SignUp
 *   path='/sign-up'
 *   forceRedirectUrl='/onboarding'
 *   signInFallbackRedirectUrl='/dashboard'
 *   signInUrl='/login'
 * />
 * ```
 *
 * @example
 * `initialValues` fills in the form, and `unsafeMetadata` is saved on the new user.
 *
 * ```tsx
 * <SignUp
 *   path='/sign-up'
 *   initialValues={{ emailAddress: 'jane@example.com' }}
 *   unsafeMetadata={{ referrer: 'newsletter' }}
 *   showOptionalFields
 * />
 * ```
 */
export const SignUp = (props: SignUpProps) => {
  const routingProps = useRoutingProps('SignUp', props);
  useEnforceCatchAllRoute('SignUp', routingProps.path, routingProps.routing, false);
  return <BaseSignUp {...routingProps} />;
};
