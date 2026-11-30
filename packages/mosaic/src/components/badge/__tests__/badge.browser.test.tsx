import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Checkmark } from '../../../icons/glyphs/checkmark';
import { Icon } from '../../icon';
import { Badge } from '../badge';

afterEach(() => cleanup());

const themes = {
  default: {},
  'wider spacing': { '--cl-spacing': '0.3125rem' },
};

function measure(badge: HTMLElement) {
  const glyph = badge.querySelector('svg');
  if (!glyph) {
    throw new Error('Badge did not render its icon');
  }
  return { box: badge.getBoundingClientRect(), icon: glyph.getBoundingClientRect() };
}

describe.each(Object.entries(themes))('Badge with an icon (%s)', (_, theme) => {
  it('sits a leading icon as far from the start as from the top', () => {
    render(
      <div style={theme}>
        <Badge>
          <Icon
            glyph={Checkmark}
            size='inherit'
          />
          Verified
        </Badge>
      </div>,
    );
    const { box, icon } = measure(screen.getByText('Verified').closest('.cl-badge') ?? document.body);
    expect(icon.left - box.left).toBeCloseTo(icon.top - box.top, 1);
  });

  it('sits a trailing icon as far from the end as from the top', () => {
    render(
      <div style={theme}>
        <Badge>
          Verified
          <Icon
            glyph={Checkmark}
            size='inherit'
          />
        </Badge>
      </div>,
    );
    const { box, icon } = measure(screen.getByText('Verified').closest('.cl-badge') ?? document.body);
    expect(box.right - icon.right).toBeCloseTo(icon.top - box.top, 1);
  });
});
