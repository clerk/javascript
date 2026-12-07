import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { tick } from '../../../../__tests__/async';
import { createActor } from '../../../../machine/create-actor';
import { linkMachine, useSignUpEmailLinkController } from '../sign-up-email-link.controller';

describe('linkMachine', () => {
  // A host's React 19.2 <Activity> hides the screen by running its effect cleanups, which stop the
  // actor and cancel the wait, and shows it by starting the actor and sending SEND again.
  it('waits again without sending a second link or resetting the cooldown when shown after being hidden', async () => {
    const sendLink = vi.fn(() => Promise.resolve());
    const waitForLink = vi.fn(() => new Promise<never>(() => {}));
    const stopWaiting = vi.fn();
    const actor = createActor(linkMachine, { context: { sendLink, waitForLink, stopWaiting } }).start();
    actor.send({ type: 'SEND' });
    await tick();
    expect(actor.getSnapshot().value).toBe('waiting');
    const { resendAvailableAt } = actor.getSnapshot().context;

    actor.stop();
    actor.start();
    actor.send({ type: 'SEND' });

    expect(actor.getSnapshot().value).toBe('waiting');
    expect(waitForLink).toHaveBeenCalledTimes(2);
    expect(sendLink).toHaveBeenCalledTimes(1);
    expect(actor.getSnapshot().context.resendAvailableAt).toBe(resendAvailableAt);
  });

  // Needs React 19.2's Activity around the whole sign-up, which the React 18 test projects cannot
  // render. The machine test above covers the transition the shown screen relies on.
  it.todo('keeps waiting for the link after a host Activity hides and shows the screen');
});

describe('useSignUpEmailLinkController', () => {
  afterEach(() => vi.useRealTimers());

  it('locks resend for sixty seconds, then stops the current wait, sends a second link and waits again', async () => {
    vi.useFakeTimers();
    const send = vi.fn(() => Promise.resolve());
    const cancel = vi.fn();
    const wait = vi.fn(() => ({ outcome: new Promise<never>(() => {}), cancel }));
    const { result } = renderHook(() =>
      useSignUpEmailLinkController({
        link: { target: 'alice@example.com', send, wait },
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
