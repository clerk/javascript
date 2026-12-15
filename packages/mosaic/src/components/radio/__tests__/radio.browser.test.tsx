import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { Radio } from '..';

afterEach(cleanup);

describe('Radio indicator positioning', () => {
  it.each(['ltr', 'rtl'])('centers the selected indicator in %s layouts', direction => {
    const { container } = render(
      <div dir={direction}>
        <Radio.Item
          aria-label='Selected'
          checked
          readOnly
        />
      </div>,
    );
    const input = screen.getByRole('radio').getBoundingClientRect();
    const indicator = container.querySelector('.cl-radio-indicator');
    if (!indicator) {
      throw new Error('Missing radio indicator');
    }
    const dot = indicator.getBoundingClientRect();
    expect(input.width).toBeGreaterThan(0);
    expect(dot.width).toBeGreaterThan(0);
    expect(dot.left + dot.width / 2).toBeCloseTo(input.left + input.width / 2, 1);
    expect(dot.top + dot.height / 2).toBeCloseTo(input.top + input.height / 2, 1);
  });
});
