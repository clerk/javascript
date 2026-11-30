import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Banner } from '..';

afterEach(() => cleanup());

const themes = {
  default: {},
  'wider spacing': { '--cl-spacing': '0.3125rem' },
  'taller leading': { '--cl-text-sm-leading': '1.9' },
};

describe('Banner icon', () => {
  it.each(Object.entries(themes))('sits as far from the side as from the top (%s)', (_, theme) => {
    render(
      <div style={theme}>
        <Banner.Root color='warning'>
          <Banner.Label>Label</Banner.Label>
        </Banner.Root>
      </div>,
    );
    const root = screen.getByText('Label').closest('.cl-banner-root');
    const icon = root?.querySelector('.cl-banner-icon');
    if (!root || !icon) {
      throw new Error('Banner did not render an icon');
    }

    const box = root.getBoundingClientRect();
    const glyph = icon.getBoundingClientRect();
    const fromSide = glyph.left + glyph.width / 2 - box.left;
    const fromTop = glyph.top + glyph.height / 2 - box.top;
    expect(fromSide).toBeCloseTo(fromTop, 1);
  });
});
