import { afterEach, describe, expect, it, vi } from 'vitest';

import { getSafeEnv } from '../get-safe-env';

const NAME = 'PUBLIC_CLERK_DOMAIN';

type Runtime = 'absent' | 'empty' | 'value' | 'throws';
type Process = 'unset' | 'empty' | 'value';

function locals(runtime: Runtime) {
  switch (runtime) {
    case 'absent':
      return {};
    case 'empty':
      return { runtime: { env: {} } };
    case 'value':
      return { runtime: { env: { [NAME]: 'from-runtime' } } };
    case 'throws':
      return {
        get runtime(): never {
          throw new Error('runtime.env is not available');
        },
      };
  }
}

function read(runtime: Runtime, processValue: Process) {
  vi.unstubAllEnvs();
  if (processValue !== 'unset') {
    vi.stubEnv(NAME, processValue === 'value' ? 'from-process' : '');
  }
  return getSafeEnv(locals(runtime) as never).domain;
}

const expected = (runtime: Runtime, processValue: Process) =>
  runtime === 'value' ? 'from-runtime' : processValue === 'value' ? 'from-process' : undefined;

describe('getSafeEnv source precedence, every combination of runtime env and process env', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reads the first source that has the variable', () => {
    for (const runtime of ['absent', 'empty', 'value', 'throws'] as const) {
      for (const processValue of ['unset', 'empty', 'value'] as const) {
        expect(read(runtime, processValue), `${runtime} / ${processValue}`).toBe(expected(runtime, processValue));
      }
    }
  });
});
