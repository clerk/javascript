import { afterEach, describe, expect, it, vi } from 'vitest';

const mount = vi.fn();

vi.mock('../mount-clerk-astro-js-components', () => ({ mountAllClerkAstroJSComponents: () => mount() }));
vi.mock('../invoke-clerk-astro-js-functions', () => ({ invokeClerkAstroJSFunctions: () => {} }));

import { runOnce } from '../run-once';

describe('runOnce', () => {
  afterEach(() => {
    (window as any).Clerk = undefined;
    mount.mockClear();
  });

  it('runs the loader once when it is called again before Clerk has loaded', async () => {
    const loader = vi.fn(() => new Promise<unknown>(() => {}));
    const run = runOnce(loader);

    void run(undefined);
    (window as any).Clerk = { loaded: false };

    await expect(run(undefined)).resolves.toBe(false);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(mount).not.toHaveBeenCalled();
  });

  it('mounts components on a later call once Clerk has loaded', async () => {
    const loader = vi.fn(() => new Promise<unknown>(() => {}));
    const run = runOnce(loader);

    void run(undefined);
    (window as any).Clerk = { loaded: true };

    await expect(run(undefined)).resolves.toBe(true);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(mount).toHaveBeenCalledTimes(1);
  });
});
