import { act } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { onTestFinished, vi } from 'vitest';

type Coords = { clientX: number; clientY: number };

/** Modifier keys held down for the length of one action, named as on a `KeyboardEvent`. */
export type Modifiers = { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean };

import { sleep } from './sleep';

/**
 * Clicks like a user: hover, press, focus, release, click. Rejects when the element has
 * `pointer-events: none`, since a user could not click it either. Modifier keys you pass are held
 * down for the click.
 *
 * @example
 * ```ts
 * await click(query.button('Open account menu'));
 * expect(query.menu()).toBeVisible();
 * await click(query.checkbox('Select row 4'), { shiftKey: true });
 * ```
 */
export async function click(element: Element, modifiers?: Modifiers): Promise<void> {
  await run(user => holding(user, modifiers, () => user.click(element)));
}

/**
 * Double-clicks like a user: two full clicks in one gesture, then `dblclick`. Rejects when the
 * element has `pointer-events: none`.
 *
 * @example
 * ```ts
 * await doubleClick(query.menuitem('Set as primary'));
 * expect(fapi.requests).toHaveLength(1);
 * ```
 */
export async function doubleClick(element: Element): Promise<void> {
  await run(user => user.dblClick(element));
}

/**
 * Moves the pointer onto an element, at the given viewport coordinates when you pass them.
 *
 * @example
 * ```ts
 * await hover(query.button('Info'));
 * expect(await query.tooltip.wait()).toHaveTextContent('Shown to admins');
 * await hover(query.menuitem('Share'), { clientX: 80, clientY: 74 });
 * ```
 */
export async function hover(element: Element, coords?: Coords): Promise<void> {
  await run(user => user.pointer({ target: element, coords }));
}

/**
 * Presses the main mouse button on an element and holds it. Release it with `mouseUp`.
 *
 * @example
 * ```ts
 * await mouseDown(query.button('Actions'));
 * expect(query.menu()).toBeVisible();
 * await mouseUp(query.menuitem('Cut'));
 * ```
 */
export async function mouseDown(element: Element): Promise<void> {
  await run(user => user.pointer({ keys: '[MouseLeft>]', target: element }));
}

/**
 * Releases the main mouse button over an element, after `mouseDown`.
 *
 * @example
 * ```ts
 * await mouseDown(query.button('Actions'));
 * await mouseUp(query.menuitem('Cut'));
 * ```
 */
export async function mouseUp(element: Element): Promise<void> {
  await run(user => user.pointer({ keys: '[/MouseLeft]', target: element }));
}

/**
 * Taps an element with a finger: a touch press and release, then a click.
 *
 * @example
 * ```ts
 * await tap(query.button('Actions'));
 * ```
 */
export async function tap(element: Element): Promise<void> {
  await run(user => user.pointer({ keys: '[TouchA]', target: element }));
}

/**
 * Moves focus to an element without a pointer or key, as a script or `autoFocus` would.
 *
 * @example
 * ```ts
 * await focus(query.button('Actions'));
 * await press.Enter();
 * ```
 */
export async function focus(element: HTMLElement): Promise<void> {
  act(() => element.focus());
  await sleep();
}

/**
 * Types text into a field, focusing it first. Without a field, types into the focused element.
 * Special characters press their keys: `\b` is Backspace, `\x7f` is Delete, `\n` is Enter and
 * `\t` is Tab.
 *
 * @example
 * ```ts
 * await type('ada@example.com', query.textbox('Email address'));
 * await type('\b');
 * ```
 */
export async function type(text: string, element?: Element): Promise<void> {
  const sequence = toKeys(text);
  await run(user => submittingOnEnter(() => (element ? user.type(element, sequence) : user.keyboard(sequence))));
}

/**
 * Deletes the whole value of a field, as a user would with select all and Backspace.
 *
 * @example
 * ```ts
 * await clear(query.textbox('Email address'));
 * await type('grace@example.com', query.textbox('Email address'));
 * ```
 */
export async function clear(element: Element): Promise<void> {
  await run(user => user.clear(element));
}

/**
 * Pastes text from the clipboard into a field, focusing it first. Without a field, pastes into
 * the focused element.
 *
 * @example
 * ```ts
 * await paste('123456', query.textbox('Enter verification code'));
 * ```
 */
export async function paste(text: string, element?: HTMLElement): Promise<void> {
  if (element) {
    act(() => element.focus());
  }
  await run(user => user.paste(text));
}

/**
 * Chooses an option on a native `<select>` by its value or its text, and fires `input` and `change`.
 *
 * @example
 * ```ts
 * await selectOption(query.combobox('Results per page'), '25');
 * ```
 */
export async function selectOption(element: Element, option: string): Promise<void> {
  await run(user => user.selectOptions(element, option));
}

/**
 * Chooses files on a file input, or on the element whose label opens one.
 *
 * @example
 * ```ts
 * await upload(query.labeled('Upload avatar'), new File(['…'], 'avatar.png', { type: 'image/png' }));
 * ```
 */
export async function upload(element: HTMLElement, files: File | File[]): Promise<void> {
  await run(user => user.upload(element, files));
}

/**
 * Presses one key on the focused element, with the browser's default action: Tab moves focus,
 * Enter and Space activate buttons, a printable key types. Shortcuts cover common keys. Modifier
 * keys you pass are held down for the press.
 *
 * @example
 * ```ts
 * await press.ArrowDown();
 * await press.Escape();
 * await press('a');
 * await press('a', { ctrlKey: true });
 * await press.End({ ctrlKey: true });
 * ```
 */
export const press = Object.assign(pressKey, {
  Enter: (modifiers?: Modifiers) => pressKey('Enter', modifiers),
  Escape: (modifiers?: Modifiers) => pressKey('Escape', modifiers),
  Space: (modifiers?: Modifiers) => pressKey(' ', modifiers),
  Tab: (modifiers?: Modifiers) => pressKey('Tab', modifiers),
  ShiftTab: () => pressKey('Tab', { shiftKey: true }),
  ArrowUp: (modifiers?: Modifiers) => pressKey('ArrowUp', modifiers),
  ArrowDown: (modifiers?: Modifiers) => pressKey('ArrowDown', modifiers),
  ArrowLeft: (modifiers?: Modifiers) => pressKey('ArrowLeft', modifiers),
  ArrowRight: (modifiers?: Modifiers) => pressKey('ArrowRight', modifiers),
  Home: (modifiers?: Modifiers) => pressKey('Home', modifiers),
  End: (modifiers?: Modifiers) => pressKey('End', modifiers),
  Backspace: (modifiers?: Modifiers) => pressKey('Backspace', modifiers),
});

async function pressKey(key: string, modifiers?: Modifiers): Promise<void> {
  const sequence = key.length === 1 ? escape(key) : `{${key}}`;
  await run(user => submittingOnEnter(() => holding(user, modifiers, () => user.keyboard(sequence))));
}

const clickedOnEnter = ['button', 'color', 'file', 'image', 'reset', 'submit'];

const blocksImplicitSubmission = [
  'text',
  'search',
  'url',
  'tel',
  'email',
  'password',
  'date',
  'month',
  'week',
  'time',
  'datetime-local',
  'number',
];

async function submittingOnEnter(action: () => Promise<void>) {
  window.addEventListener('keypress', submitOnEnter);
  try {
    await action();
  } finally {
    window.removeEventListener('keypress', submitOnEnter);
  }
}

function submitOnEnter(event: KeyboardEvent) {
  const field = event.target;
  if (event.key !== 'Enter' || event.defaultPrevented || !(field instanceof HTMLInputElement)) {
    return;
  }
  const { form } = field;
  if (!form || clickedOnEnter.includes(field.type)) {
    return;
  }
  event.preventDefault();
  const root = form.getRootNode();
  const scope = root instanceof Document || root instanceof ShadowRoot ? root : form;
  const controls = Array.from(scope.querySelectorAll('button, input')).filter(
    (control): control is HTMLButtonElement | HTMLInputElement =>
      (control instanceof HTMLButtonElement || control instanceof HTMLInputElement) && control.form === form,
  );
  const submitter = controls.find(control => control.type === 'submit' || control.type === 'image');
  if (submitter) {
    if (!submitter.matches(':disabled')) {
      submitter.click();
    }
    return;
  }
  const blocking = controls.filter(
    control => control instanceof HTMLInputElement && blocksImplicitSubmission.includes(control.type),
  );
  if (blocking.length === 1 && blocking[0] === field) {
    form.requestSubmit();
  }
}

const modifierKeys = [
  ['shiftKey', 'Shift'],
  ['ctrlKey', 'Control'],
  ['metaKey', 'Meta'],
  ['altKey', 'Alt'],
] as const;

async function holding(user: UserEvent, modifiers: Modifiers | undefined, action: () => Promise<void>) {
  const held = modifierKeys.filter(([flag]) => modifiers?.[flag]).map(([, key]) => key);
  if (held.length === 0) {
    return action();
  }
  await user.keyboard(held.map(key => `{${key}>}`).join(''));
  try {
    await action();
  } finally {
    await user.keyboard(held.map(key => `{/${key}}`).join(''));
  }
}

const specialKeys: Record<string, string> = { '\b': '{Backspace}', '\x7f': '{Delete}', '\n': '{Enter}', '\t': '{Tab}' };

function toKeys(text: string) {
  return Array.from(text, char => specialKeys[char] ?? escape(char)).join('');
}

function escape(text: string) {
  return text.replace(/[{[]/g, '$&$&');
}

let current: UserEvent | undefined;

async function run(action: (user: UserEvent) => Promise<void>) {
  const user = currentUser();
  if (vi.isFakeTimers()) {
    await withJestTimerBridge(() => action(user));
  } else {
    await action(user);
  }
  await sleep();
}

export function currentUser(): UserEvent {
  if (current) {
    return current;
  }
  const user = userEvent.setup({ advanceTimers: advanceFakeTimers });
  current = user;
  onTestFinished(() => {
    current = undefined;
  });
  return user;
}

function advanceFakeTimers(ms: number) {
  if (vi.isFakeTimers()) {
    vi.advanceTimersByTime(ms);
  }
}

async function withJestTimerBridge(action: () => Promise<void>) {
  if (Reflect.has(globalThis, 'jest')) {
    return action();
  }
  Reflect.set(globalThis, 'jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  try {
    await action();
  } finally {
    Reflect.deleteProperty(globalThis, 'jest');
  }
}
