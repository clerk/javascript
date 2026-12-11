'use client';

import type { ReactElement } from 'react';

import type { WaitlistReadyModel } from './waitlist.controller';
import { useWaitlistController } from './waitlist.controller';
import { useWaitlistModel } from './waitlist.model';
import type { WaitlistProps } from './waitlist.types';
import { WaitlistView } from './waitlist.view';

/**
 * A card where a visitor enters their email address to join your app's waitlist, then sees a
 * thank-you message. It renders `fallback` until Clerk answers.
 *
 * An `email_address` query parameter fills in the field.
 *
 * @example
 * ```tsx
 * <Waitlist />
 * ```
 *
 * @example
 * `afterJoinWaitlistUrl` sends the user on two seconds after they join. `signInUrl` is where the
 * "Sign in" link goes, and defaults to the application's sign-in URL.
 * ```tsx
 * <Waitlist
 *   afterJoinWaitlistUrl='/thanks'
 *   signInUrl='/login'
 * />
 * ```
 */
export function Waitlist({ fallback, ...options }: WaitlistProps = {}): ReactElement {
  const model = useWaitlistModel(options);

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  return <ReadyWaitlist model={model} />;
}

function ReadyWaitlist({ model }: { model: WaitlistReadyModel }) {
  const controller = useWaitlistController(model);
  return <WaitlistView {...controller} />;
}
