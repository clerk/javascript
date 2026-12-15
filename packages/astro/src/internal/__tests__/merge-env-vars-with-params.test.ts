import { afterEach, describe, expect, it, vi } from 'vitest';

import { mergeEnvVarsWithParams } from '../merge-env-vars-with-params';

describe('mergeEnvVarsWithParams', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('preserves an explicit unsafe_disableDevelopmentModeConsoleWarning false when env is true', () => {
    vi.stubEnv('PUBLIC_CLERK_UNSAFE_DISABLE_DEVELOPMENT_MODE_CONSOLE_WARNING', 'true');

    const result = mergeEnvVarsWithParams({
      unsafe_disableDevelopmentModeConsoleWarning: false,
    });

    expect(result.unsafe_disableDevelopmentModeConsoleWarning).toBe(false);
  });

  it.each([
    ['signInUrl', 'PUBLIC_CLERK_SIGN_IN_URL'],
    ['signUpUrl', 'PUBLIC_CLERK_SIGN_UP_URL'],
    ['proxyUrl', 'PUBLIC_CLERK_PROXY_URL'],
    ['domain', 'PUBLIC_CLERK_DOMAIN'],
    ['publishableKey', 'PUBLIC_CLERK_PUBLISHABLE_KEY'],
  ] as const)('prefers the %s param over %s and falls back to the env var', (key, envName) => {
    vi.stubEnv(envName, 'from-env');

    expect(mergeEnvVarsWithParams({ [key]: 'from-param' })[key]).toBe('from-param');
    expect(mergeEnvVarsWithParams({})[key]).toBe('from-env');
  });

  it('keeps telemetry off when telemetry is explicitly false', () => {
    expect(mergeEnvVarsWithParams({ telemetry: false }).telemetry).toBe(false);
  });

  it.each([
    ['false', false],
    ['true', true],
  ])('reads PUBLIC_CLERK_IS_SATELLITE=%s as isSatellite %s', (value, expected) => {
    vi.stubEnv('PUBLIC_CLERK_IS_SATELLITE', value);

    expect(mergeEnvVarsWithParams({}).isSatellite).toBe(expected);
  });
});
