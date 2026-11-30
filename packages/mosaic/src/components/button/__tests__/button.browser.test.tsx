import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Checkmark } from '../../../icons/glyphs/checkmark';
import { Icon } from '../../icon';
import { Button } from '../button';

afterEach(() => cleanup());

const pairings = [
  { size: 'xs', icon: 'sm', height: 24 },
  { size: 'sm', icon: 'sm', height: 28 },
  { size: 'md', icon: 'md', height: 32 },
  { size: 'lg', icon: 'lg', height: 36 },
] as const;

const themes = {
  default: {},
  'wider spacing': { '--cl-spacing': '0.3125rem' },
};

function renderButton(size: (typeof pairings)[number]['size'], icon: (typeof pairings)[number]['icon'], theme: object) {
  render(
    <div style={theme}>
      <Button size={size}>
        <Icon
          glyph={Checkmark}
          size={icon}
        />
        Approve
      </Button>
    </div>,
  );
  const button = screen.getByRole('button', { name: 'Approve' });
  const glyph = button.querySelector('svg');
  if (!glyph) {
    throw new Error('Button did not render its icon');
  }
  return { button: button.getBoundingClientRect(), icon: glyph.getBoundingClientRect() };
}

describe('Button with an icon', () => {
  it.each(pairings)('keeps the $size height of $height px', ({ size, icon, height }) => {
    expect(renderButton(size, icon, {}).button.height).toBe(height);
  });

  describe.each(Object.entries(themes))('%s', (_, theme) => {
    it.each(pairings)('sits the $size icon as far from the side as from the top', ({ size, icon }) => {
      const rects = renderButton(size, icon, theme);
      expect(rects.icon.left - rects.button.left).toBeCloseTo(rects.icon.top - rects.button.top, 1);
    });
  });
});
