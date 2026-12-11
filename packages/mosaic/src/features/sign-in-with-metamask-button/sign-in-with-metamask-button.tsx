'use client';

import type { ReactElement, ReactNode } from 'react';

import type { SignInWithMetamaskButtonReadyModel } from './sign-in-with-metamask-button.controller';
import { useSignInWithMetamaskButtonController } from './sign-in-with-metamask-button.controller';
import type { SignInWithMetamaskButtonOptions } from './sign-in-with-metamask-button.model';
import { useSignInWithMetamaskButtonModel } from './sign-in-with-metamask-button.model';
import type { SignInWithMetamaskButtonElementProps } from './sign-in-with-metamask-button.view';
import { SignInWithMetamaskButtonView } from './sign-in-with-metamask-button.view';

/** Everything `<SignInWithMetamaskButton />` takes: where to go after, the element it renders, and what stands in while Clerk loads. */
export interface SignInWithMetamaskButtonProps
  extends SignInWithMetamaskButtonOptions, SignInWithMetamaskButtonElementProps {
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk answers that MetaMask is not turned on as a
   * sign-in option for your app.
   */
  fallback?: ReactNode;
}

/**
 * A headless button that signs the user in with their MetaMask wallet. It ships no styles: it renders
 * a plain `<button>` labelled "Sign in with MetaMask", `children` replaces the label, and `render`
 * swaps the element for your own. Your `onClick` runs after sign-in starts, so it can't cancel
 * it. The button is disabled while the wallet asks for a signature. It renders `fallback` until Clerk
 * answers, and nothing at all when MetaMask is not turned on as a sign-in option for your app.
 *
 * @example
 * ```tsx
 * import { SignInWithMetamaskButton } from '@clerk/nextjs/preview';
 *
 * <SignInWithMetamaskButton />
 * ```
 *
 * @example
 * `redirectUrl` is where the user lands after signing in.
 * ```tsx
 * <SignInWithMetamaskButton redirectUrl='/dashboard' render={<MyButton />} />
 * ```
 */
export function SignInWithMetamaskButton({
  fallback,
  redirectUrl,
  ...props
}: SignInWithMetamaskButtonProps = {}): ReactElement | null {
  const model = useSignInWithMetamaskButtonModel({ redirectUrl });

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  if (model.status === 'hidden') {
    return null;
  }

  return (
    <ReadySignInWithMetamaskButton
      {...props}
      model={model}
    />
  );
}

function ReadySignInWithMetamaskButton({
  model,
  ...props
}: SignInWithMetamaskButtonElementProps & { model: SignInWithMetamaskButtonReadyModel }) {
  const controller = useSignInWithMetamaskButtonController(model);

  return (
    <SignInWithMetamaskButtonView
      {...props}
      {...controller}
    />
  );
}
