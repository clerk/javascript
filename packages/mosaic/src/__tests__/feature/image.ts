import { expect } from 'vitest';

import { click, query, waitFor } from '../testing';

export async function imageFile(name: string, { width = 200, height = 100, type = 'image/png' } = {}): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('expected a 2D canvas');
  }
  context.fillStyle = 'rgb(255 0 0)';
  context.fillRect(0, 0, width, height);
  const base64 = canvas.toDataURL(type).split(',')[1] ?? '';
  return new File([Uint8Array.from(atob(base64), char => char.charCodeAt(0))], name, { type });
}

/** A PNG with an animation control chunk, which browsers play as an animated PNG. */
export async function animatedPngFile(name: string): Promise<File> {
  const still = new Uint8Array(await (await imageFile(name)).arrayBuffer());
  const afterHeader = 8 + 25;
  const control = new Uint8Array([0, 0, 0, 8, ...[...'acTL'].map(char => char.charCodeAt(0)), 0, 0, 0, 1, 0, 0, 0, 0]);
  return new File([still.slice(0, afterHeader), control, new Uint8Array(4), still.slice(afterHeader)], name, {
    type: 'image/png',
  });
}

export async function saveCrop(title: string): Promise<void> {
  const dialog = await query.dialog.wait(title);
  await waitFor(() => expect(query.within(dialog).slider('Zoom')).toBeEnabled());
  await click(query.within(dialog).button('Save'));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
}
