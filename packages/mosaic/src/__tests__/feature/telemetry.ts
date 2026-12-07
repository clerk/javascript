import { vi } from 'vitest';

export const debugTelemetry = { telemetry: { debug: true } };

type Payload = Record<string, unknown>;

export function captureTelemetry(): { mounts: () => Payload[]; opens: () => Payload[] } {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {});
  vi.spyOn(console, 'groupEnd').mockImplementation(() => {});

  const payloads = (event: string) =>
    log.mock.calls
      .map(([entry]: unknown[]) => entry)
      .filter(isTelemetryEntry)
      .filter(entry => entry.event === event)
      .map(entry => entry.payload);

  return {
    mounts: () => payloads('COMPONENT_MOUNTED'),
    opens: () => payloads('COMPONENT_OPENED'),
  };
}

interface TelemetryEntry {
  event: string;
  payload: Payload;
}

function isTelemetryEntry(entry: unknown): entry is TelemetryEntry {
  return (
    typeof entry === 'object' &&
    entry !== null &&
    'event' in entry &&
    typeof entry.event === 'string' &&
    'payload' in entry &&
    typeof entry.payload === 'object' &&
    entry.payload !== null
  );
}
