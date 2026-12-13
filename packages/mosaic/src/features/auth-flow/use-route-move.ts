import { useState } from 'react';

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
      setDeparture({ from: route, origin });
      go(target, undefined, options);
    }
  };

  return { moveTo, isMoving: current !== undefined, isMovingByProvider: current?.origin === 'provider' };
}
