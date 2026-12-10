import type { ComponentOpenedTelemetry } from '../../hooks/use-component-opened-telemetry';
import type { GoogleOneTapProps } from './google-one-tap';

export function googleOneTapTelemetry({
  cancelOnTapOutside,
  itpSupport,
  fedCmSupport,
}: GoogleOneTapProps): ComponentOpenedTelemetry {
  return Object.fromEntries(
    Object.entries({ cancelOnTapOutside, itpSupport, fedCmSupport }).filter(
      (entry): entry is [string, boolean] => entry[1] !== undefined,
    ),
  );
}
