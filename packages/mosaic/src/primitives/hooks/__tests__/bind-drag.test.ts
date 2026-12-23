import { expect, it, onTestFinished, vi } from 'vitest';

import { advance, dispatch } from '../../../__tests__/testing';
import { bindDrag } from '../bind-drag';

function startPress(pointerType = 'mouse') {
  vi.useFakeTimers();
  const handle = document.createElement('button');
  document.body.append(handle);
  const callbacks = { onStart: vi.fn(), onMove: vi.fn(), onEnd: vi.fn() };
  const dispose = bindDrag(handle, new PointerEvent('pointerdown', { pointerId: 1, pointerType }), callbacks);
  onTestFinished(() => {
    dispose();
    handle.remove();
    vi.useRealTimers();
  });
  return { handle, ...callbacks, dispose };
}

it('keeps a short press available for a click and ignores other pointers', async () => {
  const { handle, onStart, onMove, onEnd } = startPress();
  await dispatch.pointerMove(handle, { pointerId: 2, clientY: 40 });
  await dispatch.pointerUp(handle, { pointerId: 2 });
  expect(onEnd).not.toHaveBeenCalled();

  await dispatch.pointerMove(handle, { pointerId: 1, clientY: 3 });
  await dispatch.pointerUp(handle, { pointerId: 1, clientY: 3 });
  expect(onStart).not.toHaveBeenCalled();
  expect(onMove).not.toHaveBeenCalled();
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(false);
});

it('batches touch movement after 8px and uses the release point before the next frame', async () => {
  const { handle, onStart, onMove, onEnd } = startPress('touch');
  await dispatch.pointerMove(handle, { pointerId: 1, clientY: 7 });
  expect(onStart).not.toHaveBeenCalled();
  await dispatch.pointerMove(handle, { pointerId: 1, clientY: 8 });
  expect(onStart).toHaveBeenCalledOnce();
  await dispatch.pointerMove(handle, { pointerId: 1, clientX: 10, clientY: 20 });
  await advance(16);
  expect(onMove).toHaveBeenCalledExactlyOnceWith(10, 20);

  await dispatch.pointerMove(handle, { pointerId: 1, clientY: 25 });
  await dispatch.pointerUp(handle, { pointerId: 1, clientX: 15, clientY: 30 });
  expect(onMove).toHaveBeenLastCalledWith(15, 30);
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(false);
  await advance(16);
  expect(onMove).toHaveBeenCalledTimes(2);
});

it.each(['blur', 'pointercancel', 'lostpointercapture'])('discards queued movement on %s', async type => {
  const { handle, onStart, onMove, onEnd } = startPress();
  await dispatch.pointerMove(handle, { pointerId: 1, clientX: 4 });
  expect(onStart).toHaveBeenCalledOnce();
  if (type === 'blur') {
    await dispatch(window, new FocusEvent('blur'));
  } else {
    await dispatch(handle, new PointerEvent(type, { pointerId: 1, bubbles: true }));
  }
  await dispatch.pointerUp(handle, { pointerId: 1 });
  await advance(16);
  expect(onMove).not.toHaveBeenCalled();
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(true);
});

it('cancels on window blur even before crossing the threshold', async () => {
  const { handle, onStart, onEnd } = startPress();
  await dispatch(window, new FocusEvent('blur'));
  await dispatch.pointerMove(handle, { pointerId: 1, clientY: 30 });
  expect(onStart).not.toHaveBeenCalled();
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(true);
});

it('silently releases a pending press when its owner disposes it', async () => {
  const { handle, dispose, onStart, onEnd } = startPress();
  dispose();
  await dispatch.pointerMove(handle, { pointerId: 1, clientY: 30 });
  await dispatch.pointerUp(handle, { pointerId: 1 });
  expect(onStart).not.toHaveBeenCalled();
  expect(onEnd).not.toHaveBeenCalled();
});
