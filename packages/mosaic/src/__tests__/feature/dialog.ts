import { expect } from 'vitest';

import { click, query, waitFor } from '../testing';

export async function openDialog(
  trigger: HTMLElement,
  options: { role?: 'dialog' | 'alertdialog'; name?: string } = {},
) {
  await click(trigger);
  const dialog = await query[options.role ?? 'dialog'].wait(options.name);
  await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  return dialog;
}
