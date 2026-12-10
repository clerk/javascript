import type { HookDoc } from '../docs-schema';

export default {
  name: 'useComponentOpenedTelemetry',
  description:
    "Records Clerk's `COMPONENT_OPENED` telemetry event when a Mosaic modal's content mounts, tagged `source: 'mosaic'`. The modal host remounts content on every open, so this records each open, whether `open` was called or the URL restored the modal. Call it as `useComponentOpenedTelemetry(component, configuration)`, with the same payload the matching `clerk.open*` method records, so old and new opens compare.",
  useFor: ['usage telemetry when a modal opens'],
  keywords: ['telemetry', 'analytics', 'usage', 'modal', 'open', 'component opened'],
  practices: [
    { do: true, text: "Call it from a modal surface's content component, named after the public component it shows." },
    {
      do: true,
      text: 'Call it from a public component Clerk records as opened rather than mounted, such as `GoogleOneTap`, instead of `useComponentMountedTelemetry`.',
    },
    {
      do: false,
      text: "Call it before opening one of Clerk's own modals, such as `clerk.openSignIn`. Clerk records those itself.",
    },
  ],
  returns: {},
  examples: [
    {
      title: 'Record a modal open',
      code: `
useComponentOpenedTelemetry('UserProfile', customPagesTelemetry(options));
`,
    },
  ],
} satisfies HookDoc<object, object>;
