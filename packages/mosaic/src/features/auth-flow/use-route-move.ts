import { useState } from 'react';
import { flushSync } from 'react-dom';

import type { WriteOptions } from '../../routing/location';

/**
 * Moves the flow to another route and reports the move until the route changes, so the screen that started it stays
 * pending until the next screen replaces it. `origin` names what started the move when a screen shows it differently.
 */
export function useRouteMove<Route extends string>(
  route: Route | undefined,
  go: (name: Route, params: undefined, options?: WriteOptions) => void,
) {
  const [departure, setDeparture] = useState<{ from: Route | undefined; origin: 'provider' | undefined }>();
  if (departure && departure.from !== route) {
    setDeparture(undefined);
  }
  const current = departure?.from === route ? departure : undefined;

  const moveTo = (target: Route, origin: 'provider' | undefined, options?: WriteOptions) => {
    if (route !== target) {
      // Virtual routing changes the route in this same update, and the leaving step keeps what it last drew while open, so
      // the move is drawn first or that step leaves with its button idle.
      flushSync(() => setDeparture({ from: route, origin }));
      go(target, undefined, options);
    }
  };

  return { moveTo, isMoving: current !== undefined, isMovingByProvider: current?.origin === 'provider' };
}
