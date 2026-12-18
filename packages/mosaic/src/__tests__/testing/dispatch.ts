import { createEvent, fireEvent } from '@testing-library/react';

import { sleep } from './sleep';

type Target = Document | Window | Node;
type EventName = keyof typeof createEvent;
type DispatchByName = (target: Target, init?: object) => Promise<boolean>;

async function dispatchEvent(target: Target, event: Event): Promise<boolean> {
  const notPrevented = fireEvent(target, event);
  await sleep();
  return notPrevented;
}

const events = Object.fromEntries(
  Object.keys(createEvent).map(name => [
    name,
    (target: Target, init?: object) =>
      dispatchEvent(target, Reflect.apply(Reflect.get(createEvent, name), createEvent, [target, init])),
  ]),
) as Record<EventName, DispatchByName>;

/**
 * Fires one DOM event, then waits for the DOM to settle like every other action. Use it only for an
 * event no action models: a pointer gesture, a drag and drop, a wheel, a window focus change, an
 * `animationend`. A click, a key press or typing goes through `click`, `press` and `type`, which fire
 * the whole sequence a user would.
 *
 * Call `dispatch.<eventName>(target, init)` to build and fire a named event, or `dispatch(target, event)`
 * with an `Event` you built. Resolves to `false` when a handler called `preventDefault()`.
 *
 * @example
 * ```ts
 * await dispatch.pointerDown(query.dialog(), { clientY: 0, pointerId: 1 });
 * await dispatch.wheel(query.img('Photo'), { deltaY: -40 });
 * expect(await dispatch.keyDown(query.textbox('Notes'), { key: 'ArrowUp' })).toBe(true);
 * await dispatch(window, new FocusEvent('blur'));
 * ```
 */
export const dispatch = Object.assign(dispatchEvent, events);
