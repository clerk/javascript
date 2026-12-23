import { getWindow, safeCapture } from '../utils/dom';

interface DragCallbacks {
  onStart: () => void;
  onMove: (x: number, y: number) => void;
  onEnd: (canceled: boolean) => void;
}

export function bindDrag(
  handle: HTMLElement,
  press: PointerEvent,
  { onStart, onMove, onEnd }: DragCallbacks,
): () => void {
  const win = getWindow(handle);
  const controller = new win.AbortController();
  const { signal } = controller;
  const threshold = press.pointerType === 'touch' ? 8 : 4;
  let dragging = false;
  let latest = press;
  let frame: number | undefined;

  function dispose() {
    if (signal.aborted) {
      return;
    }
    controller.abort();
    if (frame !== undefined) {
      win.cancelAnimationFrame(frame);
    }
    safeCapture(handle, press.pointerId, 'releasePointerCapture');
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== press.pointerId) {
      return;
    }
    if (!dragging && Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) < threshold) {
      return;
    }
    latest = event;
    frame ??= win.requestAnimationFrame(() => {
      frame = undefined;
      onMove(latest.clientX, latest.clientY);
    });
    if (!dragging) {
      dragging = true;
      onStart();
    }
  }

  function end(event?: PointerEvent) {
    if (event && event.pointerId !== press.pointerId) {
      return;
    }
    dispose();
    const released = event?.type === 'pointerup';
    if (dragging && released) {
      onMove(event.clientX, event.clientY);
    }
    onEnd(!released);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!dragging && (event.key === 'Escape' || event.key === 'Tab')) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
      end();
    }
  }

  safeCapture(handle, press.pointerId, 'setPointerCapture');
  win.addEventListener('keydown', onKeyDown, { capture: true, signal });
  win.addEventListener('pointermove', move, { capture: true, signal });
  win.addEventListener('pointerup', end, { capture: true, signal });
  win.addEventListener('pointercancel', end, { capture: true, signal });
  handle.addEventListener('lostpointercapture', end, { signal });
  win.addEventListener('blur', () => end(), { signal });
  return dispose;
}
