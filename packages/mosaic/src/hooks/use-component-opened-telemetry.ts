import { useClerk } from '@clerk/shared/react';
import { eventPrebuiltComponentOpened } from '@clerk/shared/telemetry';
import { useEffect } from 'react';

export type ComponentOpenedTelemetry = Record<string, boolean | number | string>;

export function useComponentOpenedTelemetry(component: string, configuration: ComponentOpenedTelemetry = {}): void {
  const { telemetry } = useClerk();

  useEffect(() => {
    telemetry?.record(eventPrebuiltComponentOpened(component, undefined, { source: 'mosaic', ...configuration }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Modal content remounts on every open, and GoogleOneTap mounts once per prompt, so one record per mount is one per open.
  }, [telemetry]);
}
