// @vitest-environment node
import { RouterContextProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clerkClient } from '../clerkClient';
import type { DataFunctionArgs } from '../loadOptions';

const createArgs = () =>
  ({
    request: new Request('http://clerk.com'),
    context: new RouterContextProvider(),
    params: {},
  }) as unknown as DataFunctionArgs;

describe('clerkClient telemetry', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubEnv('CLERK_SECRET_KEY', 'sk_test_xxx');
    vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', 'pk_test_Y2xlcmsuZXhhbXBsZS5hY2NvdW50cy5kZXYk');
    vi.stubEnv('CLERK_TELEMETRY_DISABLED', undefined);
    vi.stubEnv('VITE_CLERK_TELEMETRY_DISABLED', undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('is enabled for a development instance by default', () => {
    expect(clerkClient(createArgs()).telemetry.isEnabled).toBe(true);
  });

  it.each(['1', 'true'])('is disabled by VITE_CLERK_TELEMETRY_DISABLED=%s', value => {
    vi.stubEnv('VITE_CLERK_TELEMETRY_DISABLED', value);

    expect(clerkClient(createArgs()).telemetry.isEnabled).toBe(false);
  });

  it('is disabled by CLERK_TELEMETRY_DISABLED passed through the loader context', () => {
    const args = createArgs();
    (args.context as any).cloudflare = { env: { CLERK_TELEMETRY_DISABLED: 'true' } };

    expect(clerkClient(args).telemetry.isEnabled).toBe(false);
  });

  it('stays enabled when VITE_CLERK_TELEMETRY_DISABLED=false', () => {
    vi.stubEnv('VITE_CLERK_TELEMETRY_DISABLED', 'false');

    expect(clerkClient(createArgs()).telemetry.isEnabled).toBe(true);
  });
});
