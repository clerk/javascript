import type { HookDoc } from '../docs-schema';

export default {
  name: 'useComponentMountedTelemetry',
  description:
    "Records Clerk's `COMPONENT_MOUNTED` telemetry event once, when a public component mounts and Clerk's telemetry is ready, tagged `source: 'mosaic'`. Call it as `useComponentMountedTelemetry(component, configuration?)`.",
  useFor: ['usage telemetry when a public component mounts'],
  keywords: ['telemetry', 'analytics', 'usage', 'mount', 'component mounted'],
  practices: [
    {
      do: true,
      text: 'Call it from the public wrapper only, and render a non-recording inner component when one public component renders another.',
    },
    {
      do: true,
      text: 'Summarize configuration as modes, flags and counts.',
    },
    { do: false, text: 'Pass URLs, ids, labels or anything the user typed.' },
  ],
  returns: {},
  examples: [
    {
      title: 'Record a mount with its configuration',
      code: `
useComponentMountedTelemetry('SignInButton', { mode, withSignUp: Boolean(withSignUp) });
`,
    },
  ],
} satisfies HookDoc<object, object>;
