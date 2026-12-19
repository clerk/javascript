'use client';

import type { SignInProps as MosaicSignInProps, SignUpProps as MosaicSignUpProps } from '@clerk/mosaic/ui';
import { SignIn as BaseSignIn, SignUp as BaseSignUp } from '@clerk/mosaic/ui';
import { useRoutingProps } from '@clerk/react/internal';
import React from 'react';

import { useEnforceCatchAllRoute } from './hooks/useEnforceCatchAllRoute';

/**
 * Everything `<SignIn />` takes: where its screens live, where the user goes next, and what a social sign-in does when
 * the user has no account.
 */
export interface SignInProps extends Omit<MosaicSignInProps, 'routing' | 'path'> {
  /**
   * Where the sign-in keeps the screen that is open. `path` puts it in the URL's pathname, and it is the only mode
   * for now. Path routing supports the App Router without a `basePath`. The Pages Router and a `basePath` aren't
   * supported yet.
   *
   * @default 'path'
   */
  routing?: 'path';
  /**
   * The route the sign-in's screens are nested under, such as `/sign-in` for `/sign-in/factor-one`. It's required with
   * path routing, and it must be the route `<SignIn />` renders on.
   */
  path: string;
}

/**
 * A card that signs a user in with an email address or username and then a password, an email code or an SMS code, or
 * with a social connection. It also resets a forgotten password, asks for a second factor or checks a new device when
 * the sign-in needs one, then shows the session tasks after it. It renders `fallback` until Clerk answers.
 *
 * Each screen goes in the URL under `path`, so it needs a catch-all route at that path. Render it from that route's
 * `layout.tsx`, inside `<UIProvider>`, with a `page.tsx` that renders nothing. Next.js replaces a catch-all `page.tsx`
 * when the session changes, so rendered there the card can go back to an earlier screen while it finishes.
 *
 * It doesn't support everything `<SignIn />` from `@clerk/nextjs` does yet. Keep that one if your app uses:
 *
 * - A phone number as an identifier.
 * - Passkeys or email links, as a first or second factor.
 * - Enterprise connections or Web3 wallets.
 * - Invitation or sign-in token links, which carry `__clerk_ticket`.
 * - Sign-in and sign-up in one flow. `<SignIn />` from `@clerk/nextjs` does this when `signInUrl` is a path in your app
 *   and `signUpUrl` isn't set, unless sign-up is restricted.
 *
 * A Protect challenge during sign-in shows in the existing Clerk UI's modal, so it needs that UI loaded.
 *
 * @example
 * ```tsx
 * // app/sign-in/layout.tsx
 * 'use client';
 *
 * import { SignIn, UIProvider } from '@clerk/nextjs/preview';
 *
 * export default function Layout() {
 *   return (
 *     <UIProvider>
 *       <SignIn path='/sign-in' />
 *     </UIProvider>
 *   );
 * }
 *
 * // app/sign-in/[[...sign-in]]/page.tsx
 * export default function Page() {
 *   return null;
 * }
 * ```
 *
 * @example
 * `forceRedirectUrl` is where a finished sign-in lands, over `redirect_url` in the query. `signUpFallbackRedirectUrl`
 * is where it lands when a social sign-in creates an account instead. `signUpUrl` is where the Sign up link goes.
 *
 * ```tsx
 * <SignIn
 *   path='/sign-in'
 *   forceRedirectUrl='/dashboard'
 *   signUpFallbackRedirectUrl='/onboarding'
 *   signUpUrl='/register'
 * />
 * ```
 */
export const SignIn = (props: SignInProps) => {
  const routingProps = useRoutingProps('SignIn', props);
  useEnforceCatchAllRoute('SignIn', routingProps.path, routingProps.routing, false, false);
  return <BaseSignIn {...routingProps} />;
};

/**
 * Everything `<SignUp />` takes: where its screens live, what the form starts with, what the new user carries, and
 * where the user goes next.
 */
export interface SignUpProps extends Omit<MosaicSignUpProps, 'routing' | 'path'> {
  /**
   * Where the sign-up keeps the screen that is open. `path` puts it in the URL's pathname, and it is the only mode
   * for now. Path routing supports the App Router without a `basePath`. The Pages Router and a `basePath` aren't
   * supported yet.
   *
   * @default 'path'
   */
  routing?: 'path';
  /**
   * The route the sign-up's screens are nested under, such as `/sign-up` for `/sign-up/verify-email-address`. It is
   * required with path routing, and it must be the route `<SignUp />` renders on.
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
 * When a new user picks a social provider on `<SignIn />` or Google One Tap and the instance still needs something from
 * them, such as legal consent or a username, `<SignUp />` opens on the screen that asks for it. While the existing
 * Clerk UI is loaded, a Protect challenge during sign-up shows in its modal.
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
  useEnforceCatchAllRoute('SignUp', routingProps.path, routingProps.routing, false, false);
  return <BaseSignUp {...routingProps} />;
};
