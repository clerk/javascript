import { afterEach, describe, expect, it, vi } from 'vitest';

const mount = vi.fn();
const invoke = vi.fn();

vi.mock('../mount-clerk-astro-js-components', () => ({ mountAllClerkAstroJSComponents: () => mount() }));
vi.mock('../invoke-clerk-astro-js-functions', () => ({ invokeClerkAstroJSFunctions: () => invoke() }));

import { runOnce } from '../run-once';

type Action = 'call' | 'no-clerk' | 'clerk-loading' | 'clerk-loaded';
const ACTIONS: Action[] = ['call', 'no-clerk', 'clerk-loading', 'clerk-loaded'];

function sequences(maxLength: number) {
  let current: Action[][] = [[]];
  const all: Action[][] = [[]];
  for (let length = 1; length <= maxLength; length++) {
    current = current.flatMap(prefix => ACTIONS.map(action => [...prefix, action]));
    all.push(...current);
  }
  return all;
}

function setClerk(action: Exclude<Action, 'call'>) {
  (window as any).Clerk = action === 'no-clerk' ? undefined : { loaded: action === 'clerk-loaded' };
}

describe('runOnce, every sequence of up to 5 calls and window.Clerk changes', () => {
  afterEach(() => {
    (window as any).Clerk = undefined;
  });

  it('runs the loader exactly once, and each later call reports and mounts according to window.Clerk at that moment', async () => {
    for (const sequence of sequences(5)) {
      (window as any).Clerk = undefined;
      mount.mockClear();
      invoke.mockClear();
      const loader = vi.fn(() => new Promise<unknown>(() => {}));
      const run = runOnce(loader);
      let calls = 0;
      let expectedMounts = 0;
      for (const action of sequence) {
        if (action !== 'call') {
          setClerk(action);
          continue;
        }
        calls++;
        const result = run(undefined);
        if (calls > 1) {
          const loaded = (window as any).Clerk ? (window as any).Clerk.loaded : false;
          expectedMounts += loaded ? 1 : 0;
          await expect(result, sequence.join(',')).resolves.toBe(loaded);
        }
      }
      expect(loader, sequence.join(',')).toHaveBeenCalledTimes(Math.min(calls, 1));
      expect(mount).toHaveBeenCalledTimes(expectedMounts);
      expect(invoke).toHaveBeenCalledTimes(expectedMounts);
    }
  });

  it.fails('tries to load again after the first load failed', async () => {
    const loader = vi.fn(() => Promise.reject(new Error('Failed to download latest ClerkJS.')));
    const run = runOnce(loader);
    await run(undefined).catch(() => {});
    await run(undefined);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
