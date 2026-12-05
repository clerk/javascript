import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { DirectionProvider } from '../../../primitives/direction-provider';
import { Otp } from '../otp';

afterEach(() => cleanup());

const left = (element: HTMLElement) => Math.round(element.getBoundingClientRect().left);

describe('Otp on a right-to-left page', () => {
  function setup() {
    render(
      <DirectionProvider direction='rtl'>
        <div
          dir='rtl'
          style={{ width: 320 }}
        >
          <Otp
            length={4}
            aria-label='Code'
            defaultValue='12'
          />
        </div>
      </DirectionProvider>,
    );
    const slots = screen.getAllByRole('textbox');
    const ring = screen.getByRole('group', { name: 'Code' }).querySelector(':scope > [aria-hidden]');
    if (!(ring instanceof HTMLElement)) {
      throw new Error('ring not rendered');
    }
    return { slots, ring };
  }

  it('lays the slots out left to right', () => {
    const { slots } = setup();
    const lefts = slots.map(left);
    expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
    expect(lefts[0]).toBeLessThan(lefts[3]);
  });

  it('puts the ring on the focused slot', async () => {
    const { slots, ring } = setup();
    await userEvent.click(slots[2]);
    expect(slots[2]).toHaveFocus();
    await expect.poll(() => left(ring)).toBe(left(slots[2]));
  });
});
