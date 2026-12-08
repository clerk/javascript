import { afterEach, describe, expect, it, vi } from 'vitest';

import { getPublicEnvVariables } from '../env';

describe('getPublicEnvVariables', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reads the environment once per request context', () => {
    vi.stubEnv('VITE_CLERK_SIGN_IN_URL', '/first');
    const context = {};

    const first = getPublicEnvVariables(context);
    vi.stubEnv('VITE_CLERK_SIGN_IN_URL', '/second');

    expect(getPublicEnvVariables(context)).toBe(first);
    expect(getPublicEnvVariables(context).signInUrl).toBe('/first');
  });

  it('reads the environment again for the next request context', () => {
    vi.stubEnv('VITE_CLERK_SIGN_IN_URL', '/first');
    getPublicEnvVariables({});
    vi.stubEnv('VITE_CLERK_SIGN_IN_URL', '/second');

    expect(getPublicEnvVariables({}).signInUrl).toBe('/second');
  });

  it('reads the environment on every call when there is no context', () => {
    vi.stubEnv('VITE_CLERK_SIGN_IN_URL', '/first');
    getPublicEnvVariables(undefined);
    vi.stubEnv('VITE_CLERK_SIGN_IN_URL', '/second');

    expect(getPublicEnvVariables(undefined).signInUrl).toBe('/second');
  });

  it('prefers the VITE_ prefixed variable over the unprefixed one', () => {
    vi.stubEnv('VITE_CLERK_SIGN_UP_URL', '/vite');
    vi.stubEnv('CLERK_SIGN_UP_URL', '/plain');

    expect(getPublicEnvVariables({}).signUpUrl).toBe('/vite');
  });

  it.each([
    ['true', true],
    ['1', true],
    ['false', false],
    ['0', false],
    ['', false],
  ])('parses CLERK_IS_SATELLITE=%s as %s', (value, expected) => {
    vi.stubEnv('CLERK_IS_SATELLITE', value);

    expect(getPublicEnvVariables({}).isSatellite).toBe(expected);
  });
});
