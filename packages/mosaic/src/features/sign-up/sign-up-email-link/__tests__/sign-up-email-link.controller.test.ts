import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSignUpEmailLinkController } from '../sign-up-email-link.controller';

describe('useSignUpEmailLinkController', () => {
  afterEach(() => vi.useRealTimers());

  it('locks resend for sixty seconds, then stops the current wait, sends a second link and waits again', async () => {
    vi.useFakeTimers();
    const send = vi.fn(() => Promise.resolve());
    const cancel = vi.fn();
    const wait = vi.fn(() => ({ outcome: new Promise<never>(() => {}), cancel }));
    const { result } = renderHook(() =>
      useSignUpEmailLinkController({
        link: { target: 'alice@example.com', needsLink: true, send, wait },
        onNext: () => {},
        isPending: false,
      }),
    );
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(send).toHaveBeenCalledTimes(1);
    expect(wait).toHaveBeenCalledTimes(1);
    expect(result.current.canResend).toBe(false);

    await act(async () => vi.advanceTimersByTimeAsync(59_000));
    expect(result.current.canResend).toBe(false);
    act(() => result.current.onResend());
    expect(send).toHaveBeenCalledTimes(1);

    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(result.current.canResend).toBe(true);
    expect(cancel).not.toHaveBeenCalled();

    await act(async () => {
      result.current.onResend();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(cancel).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledTimes(2);
    expect(result.current.canResend).toBe(false);
  });
});
