import { act, getConfig } from '@testing-library/react';
import { vi } from 'vitest';

/**
 * Waits for the DOM to settle after an interaction: two animation frames around a macrotask, with
 * React free to render and run effects in between. Every action calls it, so a test never waits by hand.
 * Under fake timers it only flushes microtasks: the test owns the clock and moves it with `advance`.
 *
 * @example
 * ```ts
 * someExternalStore.emit();
 * await sleep();
 * expect(query.status()).toHaveTextContent('Saved');
 * ```
 */
export async function sleep(): Promise<void> {
  if (vi.isFakeTimers()) {
    await act(async () => {});
    return;
  }
  await getConfig().asyncWrapper(async () => {
    await nextFrame();
    await new Promise(resolve => setTimeout(resolve, 0));
    await nextFrame();
  });
}

/**
 * Moves fake timers forward by `ms` and lets React render what fired. Call `vi.useFakeTimers()` first.
 *
 * @example
 * ```ts
 * vi.useFakeTimers();
 * await render(<VerificationCode />);
 * await advance(30_000);
 * expect(query.button('Resend')).toBeEnabled();
 * ```
 */
export async function advance(ms: number): Promise<void> {
  if (!vi.isFakeTimers()) {
    throw new Error('advance(ms) moves fake timers. Call vi.useFakeTimers() before it.');
  }
  const previous = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', false);
  try {
    await vi.advanceTimersByTimeAsync(ms);
  } finally {
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', previous);
  }
  await act(async () => {});
}

/**
 * Waits for exactly one animation frame. Only for a test that measures layout frame by frame; to
 * wait for the DOM to settle, use `sleep`.
 *
 * @example
 * ```ts
 * for (let frame = 0; frame < 20; frame++) {
 *   await nextFrame();
 *   sizes.push(footer.getBoundingClientRect().height);
 * }
 * ```
 */
export function nextFrame(): Promise<number> {
  return new Promise(resolve => requestAnimationFrame(resolve));
}
