'use client';

import type { ReactElement } from 'react';

import type { SignOutButtonReadyModel } from './sign-out-button.controller';
import { useSignOutButtonController } from './sign-out-button.controller';
import { useSignOutButtonModel } from './sign-out-button.model';
import type { SignOutButtonProps } from './sign-out-button.types';
import type { SignOutButtonElementProps } from './sign-out-button.view';
import { SignOutButtonView } from './sign-out-button.view';

/**
 * A headless button that signs the user out. It ships no styles: it renders a plain `<button>`
 * labelled "Sign out", `children` replaces the label, and `render` swaps the element for your own.
 * Your `onClick` runs after signing out starts, so it can't cancel it. The button is disabled while
 * signing out. Without `sessionId`, every account signed in on this device is signed out. It renders
 * `fallback` until Clerk answers, and nothing at all when nobody is signed in.
 *
 * @example
 * ```tsx
 * import { SignOutButton } from '@clerk/nextjs/preview';
 *
 * <SignOutButton />
 * ```
 *
 * @example
 * `sessionId` signs out one session and leaves the others signed in.
 * ```tsx
 * <SignOutButton sessionId={session.id} redirectUrl='/goodbye' />
 * ```
 */
export function SignOutButton({
  fallback,
  redirectUrl,
  sessionId,
  ...props
}: SignOutButtonProps = {}): ReactElement | null {
  const model = useSignOutButtonModel({ redirectUrl, sessionId });

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  if (model.status === 'hidden') {
    return null;
  }

  return (
    <ReadySignOutButton
      {...props}
      model={model}
    />
  );
}

function ReadySignOutButton({ model, ...props }: SignOutButtonElementProps & { model: SignOutButtonReadyModel }) {
  const controller = useSignOutButtonController(model);

  return (
    <SignOutButtonView
      {...props}
      {...controller}
    />
  );
}
