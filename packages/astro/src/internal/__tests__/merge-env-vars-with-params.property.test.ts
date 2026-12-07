import { afterEach, describe, expect, it, vi } from 'vitest';

import { mergeEnvVarsWithParams } from '../merge-env-vars-with-params';

type Params = NonNullable<Parameters<typeof mergeEnvVarsWithParams>[0]>;

const ABSENT = Symbol('absent');
const UNSET = Symbol('unset');

function merge(key: string, param: unknown, envName: string, env: string | typeof UNSET) {
  vi.unstubAllEnvs();
  if (env !== UNSET) {
    vi.stubEnv(envName, env);
  }
  const params = (param === ABSENT ? {} : { [key]: param }) as Params;
  return mergeEnvVarsWithParams(params) as Record<string, unknown>;
}

const STRING_OPTIONS: Array<[string, string]> = [
  ['signInUrl', 'PUBLIC_CLERK_SIGN_IN_URL'],
  ['signUpUrl', 'PUBLIC_CLERK_SIGN_UP_URL'],
  ['proxyUrl', 'PUBLIC_CLERK_PROXY_URL'],
  ['domain', 'PUBLIC_CLERK_DOMAIN'],
  ['publishableKey', 'PUBLIC_CLERK_PUBLISHABLE_KEY'],
  ['__internal_clerkJSUrl', 'PUBLIC_CLERK_JS_URL'],
  ['__internal_clerkJSVersion', 'PUBLIC_CLERK_JS_VERSION'],
  ['__internal_clerkUIUrl', 'PUBLIC_CLERK_UI_URL'],
  ['__internal_clerkUIVersion', 'PUBLIC_CLERK_UI_VERSION'],
];

describe('mergeEnvVarsWithParams precedence, every combination of the listed values', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(STRING_OPTIONS)(
    '%s: a non-empty param wins over %s, and the env var fills in when the param is absent',
    (key, envName) => {
      for (const param of [ABSENT, 'from-param'] as const) {
        for (const env of [UNSET, 'from-env'] as const) {
          const expected = param !== ABSENT ? param : env !== UNSET ? env : key === 'publishableKey' ? '' : undefined;
          expect(merge(key, param, envName, env)[key], `${String(param)} / ${String(env)}`).toBe(expected);
        }
      }
    },
  );

  it('unsafe_disableDevelopmentModeConsoleWarning: an explicit boolean param wins over the env var', () => {
    const envName = 'PUBLIC_CLERK_UNSAFE_DISABLE_DEVELOPMENT_MODE_CONSOLE_WARNING';
    for (const param of [ABSENT, true, false] as const) {
      for (const env of [UNSET, 'true', 'false'] as const) {
        const expected = param !== ABSENT ? param : env === 'true';
        expect(
          merge('unsafe_disableDevelopmentModeConsoleWarning', param, envName, env)
            .unsafe_disableDevelopmentModeConsoleWarning,
        ).toBe(expected);
      }
    }
  });

  it('telemetry: an explicit telemetry false param keeps telemetry off', () => {
    expect(merge('telemetry', false, 'PUBLIC_CLERK_TELEMETRY_DISABLED', UNSET).telemetry).toBe(false);
  });

  it('isSatellite: on only when the param or PUBLIC_CLERK_IS_SATELLITE enables it', () => {
    for (const param of [ABSENT, true, false] as const) {
      for (const env of [UNSET, 'true', 'false'] as const) {
        const label = `${param === ABSENT ? 'absent' : String(param)}/${env === UNSET ? 'unset' : env}`;
        const actual = merge('isSatellite', param, 'PUBLIC_CLERK_IS_SATELLITE', env).isSatellite;
        expect(actual, label).toBe(param === true || env === 'true');
      }
    }
  });
});
