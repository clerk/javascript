'use client';

import type { ReactElement } from 'react';
import { useMemo } from 'react';

import { CardContext } from '../../components/card';
import { useUrlReady } from '../../routing/use-url';
import type { WaitlistReadyModel } from './waitlist.controller';
import { useWaitlistController } from './waitlist.controller';
import { useWaitlistModel } from './waitlist.model';
import type { WaitlistProps } from './waitlist.types';
import { WaitlistView } from './waitlist.view';

/**
 * A card where a visitor enters their email address to join your app's waitlist, then sees a
 * thank-you message. It renders `fallback` until Clerk loads.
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
export function Waitlist(props: WaitlistProps = {}): ReactElement {
  const isUrlReady = useUrlReady();
  return isUrlReady ? <WaitlistContent {...props} /> : <>{props.fallback}</>;
}

function WaitlistContent({ fallback, elevation, ...options }: WaitlistProps): ReactElement {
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
