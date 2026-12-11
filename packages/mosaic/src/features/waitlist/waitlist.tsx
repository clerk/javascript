'use client';

import type { ReactElement, ReactNode } from 'react';
import { useMemo } from 'react';

import type { CardElevationProps } from '../../components/card';
import { CardContext } from '../../components/card';
import type { WaitlistReadyModel } from './waitlist.controller';
import { useWaitlistController } from './waitlist.controller';
import type { WaitlistModelOptions } from './waitlist.model';
import { useWaitlistModel } from './waitlist.model';
import { WaitlistView } from './waitlist.view';

/** Everything `<Waitlist />` takes: where the user goes after joining, and where the "Sign in" link points. */
export interface WaitlistProps extends WaitlistModelOptions, CardElevationProps {
  /** Rendered while Clerk loads. */
  fallback?: ReactNode;
}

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
export function Waitlist({ fallback, elevation, ...options }: WaitlistProps = {}): ReactElement {
  const model = useWaitlistModel(options);
  const cardDefaults = useMemo(() => ({ elevation }), [elevation]);

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  return (
    <CardContext.Provider value={cardDefaults}>
      <ReadyWaitlist model={model} />
    </CardContext.Provider>
  );
}

function ReadyWaitlist({ model }: { model: WaitlistReadyModel }) {
  const controller = useWaitlistController(model);
  return <WaitlistView {...controller} />;
}
