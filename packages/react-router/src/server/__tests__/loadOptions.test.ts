// @vitest-environment node
import { RouterContextProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type DataFunctionArgs, loadOptions } from '../loadOptions';

const createArgs = (url = 'https://app.example.com/dashboard') =>
  ({
    request: new Request(url),
    context: new RouterContextProvider(),
    params: {},
  }) as unknown as DataFunctionArgs;

const CLERK_ENV = [
  'CLERK_SECRET_KEY',
  'CLERK_JWT_KEY',
  'CLERK_MACHINE_SECRET_KEY',
  'CLERK_PUBLISHABLE_KEY',
  'CLERK_SIGN_IN_URL',
  'CLERK_SIGN_UP_URL',
  'CLERK_DOMAIN',
  'CLERK_IS_SATELLITE',
  'CLERK_PROXY_URL',
];

describe('loadOptions', () => {
  beforeEach(() => {
    CLERK_ENV.forEach(name => {
      vi.stubEnv(name, undefined);
      vi.stubEnv(`VITE_${name}`, undefined);
    });
    vi.stubEnv('CLERK_SECRET_KEY', 'sk_test_env');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reads keys and URLs from the environment', () => {
    vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', 'pk_test_env');
    vi.stubEnv('CLERK_JWT_KEY', 'jwt_env');
    vi.stubEnv('CLERK_MACHINE_SECRET_KEY', 'ak_env');
    vi.stubEnv('VITE_CLERK_SIGN_IN_URL', '/env-sign-in');
    vi.stubEnv('CLERK_SIGN_UP_URL', '/env-sign-up');

    const options = loadOptions(createArgs());

    expect(options.secretKey).toBe('sk_test_env');
    expect(options.publishableKey).toBe('pk_test_env');
    expect(options.jwtKey).toBe('jwt_env');
    expect(options.machineSecretKey).toBe('ak_env');
    expect(options.signInUrl).toBe('/env-sign-in');
    expect(options.signUpUrl).toBe('/env-sign-up');
    expect(options.isSatellite).toBe(false);
  });

  it('prefers options passed to clerkMiddleware() over the environment', () => {
    vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', 'pk_test_env');
    vi.stubEnv('CLERK_JWT_KEY', 'jwt_env');
    vi.stubEnv('VITE_CLERK_SIGN_IN_URL', '/env-sign-in');

    const options = loadOptions(createArgs(), {
      secretKey: 'sk_test_option',
      publishableKey: 'pk_test_option',
      jwtKey: 'jwt_option',
      signInUrl: '/option-sign-in',
    });

    expect(options.secretKey).toBe('sk_test_option');
    expect(options.publishableKey).toBe('pk_test_option');
    expect(options.jwtKey).toBe('jwt_option');
    expect(options.signInUrl).toBe('/option-sign-in');
  });

  it('prefers the VITE_ prefixed variable over the unprefixed one', () => {
    vi.stubEnv('VITE_CLERK_SIGN_IN_URL', '/vite');
    vi.stubEnv('CLERK_SIGN_IN_URL', '/plain');

    expect(loadOptions(createArgs()).signInUrl).toBe('/vite');
  });

  it('resolves a relative proxy URL against the request origin', () => {
    expect(loadOptions(createArgs(), { proxyUrl: '/__clerk' }).proxyUrl).toBe('https://app.example.com/__clerk');
  });

  it('passes the request URL to function options', () => {
    const options = loadOptions(createArgs('https://tenant.example.com/dashboard'), {
      isSatellite: url => url.hostname === 'tenant.example.com',
      domain: url => url.host,
      signInUrl: 'https://primary.example.com/sign-in',
    });

    expect(options.isSatellite).toBe(true);
    expect(options.domain).toBe('tenant.example.com');
  });

  it.each(['false', '0', ''])('does not treat CLERK_IS_SATELLITE=%s as a satellite app', value => {
    vi.stubEnv('CLERK_IS_SATELLITE', value);

    expect(loadOptions(createArgs()).isSatellite).toBe(false);
  });

  it('throws when there is no secret key', () => {
    vi.stubEnv('CLERK_SECRET_KEY', undefined);

    expect(() => loadOptions(createArgs())).toThrow(/A secretKey must be provided/);
  });

  it('throws for a satellite app without a domain or proxy URL', () => {
    vi.stubEnv('CLERK_IS_SATELLITE', 'true');

    expect(() => loadOptions(createArgs())).toThrow(/Missing domain and proxyUrl/);
  });
});
