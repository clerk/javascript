import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { Textarea } from '../textarea';

afterEach(() => cleanup());

describe('Textarea', () => {
  it('uses rows as a minimum, grows with additional lines and shrinks when cleared', async () => {
    const { rerender } = render(<Textarea aria-label='Notes' />);
    const control = screen.getByRole('textbox');
    expect(getComputedStyle(control).resize).toBe('vertical');
    const fourRows = control.clientHeight;
    const lineHeight = parseFloat(getComputedStyle(control).lineHeight);

    rerender(
      <Textarea
        aria-label='Notes'
        rows={2}
      />,
    );
    const twoRows = control.clientHeight;
    expect(fourRows - twoRows).toBeCloseTo(2 * lineHeight, 0);

    const notes = page.getByRole('textbox', { name: 'Notes' });
    await notes.fill('first\nsecond\nthird\nfourth');
    expect(control.clientHeight).toBe(fourRows);
    await notes.fill('');
    expect(control.clientHeight).toBe(twoRows);
  });

  it('allows vertical resizing of read-only text', () => {
    render(
      <Textarea
        aria-label='Notes'
        readOnly
      />,
    );
    expect(getComputedStyle(screen.getByRole('textbox')).resize).toBe('vertical');
  });

  it('keeps overflowing disabled content reachable by pointer', () => {
    render(
      <Textarea
        aria-label='Notes'
        disabled
        rows={1}
        defaultValue={'first\nsecond\nthird'}
      />,
    );
    const control = screen.getByRole('textbox');
    expect(getComputedStyle(control).resize).toBe('none');
    control.style.maxHeight = '3rem';
    expect(control.scrollHeight).toBeGreaterThan(control.clientHeight);
    const box = control.getBoundingClientRect();
    expect(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)).toBe(control);
  });
});
