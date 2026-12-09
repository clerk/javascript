import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { DirectionProvider } from '../../../primitives/direction-provider';
import { Field } from '../../field';
import { Otp } from '../otp';

afterEach(() => cleanup());

const left = (element: Element) => Math.round(element.getBoundingClientRect().left);

function slots(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('.cl-otp-slot'));
}

function ring(): HTMLElement {
  const element = document.querySelector('.cl-otp-ring');
  if (!(element instanceof HTMLElement)) {
    throw new Error('ring not rendered');
  }
  return element;
}

describe('Otp on a right-to-left page', () => {
  function setup() {
    render(
      <DirectionProvider direction='rtl'>
        <div
          dir='rtl'
          style={{ width: 320 }}
        >
          <Otp
            maxLength={4}
            aria-label='Code'
            defaultValue='12'
          />
        </div>
      </DirectionProvider>,
    );
  }

  it('lays the slots out left to right', () => {
    setup();
    const lefts = slots().map(left);
    expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
    expect(lefts[0]).toBeLessThan(lefts[3]);
  });

  it('puts the ring on the pressed slot', async () => {
    setup();
    await userEvent.click(slots()[2], { force: true });
    expect(screen.getByRole('textbox', { name: 'Code' })).toHaveFocus();
    await expect.poll(() => left(ring())).toBe(left(slots()[2]));
  });
});

describe('Otp width', () => {
  it('shrinks the slots to fit a narrow container', () => {
    render(
      <div style={{ width: 200 }}>
        <Otp
          maxLength={6}
          aria-label='Code'
        />
      </div>,
    );
    const root = document.querySelector('.cl-otp');
    expect(root?.getBoundingClientRect().width).toBeLessThanOrEqual(200);
    const widths = slots().map(slot => slot.getBoundingClientRect().width);
    widths.forEach(width => expect(width).toBeCloseTo(widths[0], 0));
    expect(widths[0]).toBeLessThan(48);
  });

  it.each([
    ['start', 0],
    ['center', 1],
  ] as const)('sits at the %s of a Field', (align, share) => {
    render(
      <div style={{ width: 600 }}>
        <Field.Root align={align}>
          <Field.Label>Code</Field.Label>
          <Otp maxLength={6} />
        </Field.Root>
      </div>,
    );
    const field = document.querySelector('.cl-otp')?.parentElement?.getBoundingClientRect();
    const root = document.querySelector('.cl-otp')?.getBoundingClientRect();
    if (!field || !root) {
      throw new Error('Otp not rendered');
    }
    expect(root.width).toBeLessThan(field.width);
    expect(root.left - field.left).toBeCloseTo((share * (field.width - root.width)) / 2, 0);
  });
});

describe('Otp ring duration', () => {
  async function glideDurations(ringDuration?: string) {
    const { container } = render(
      <Otp
        maxLength={4}
        aria-label='Code'
      />,
    );
    if (ringDuration !== undefined) {
      container.style.setProperty('--cl-otp-ring-duration', ringDuration);
    }
    await userEvent.click(slots()[0], { force: true });
    await userEvent.keyboard('1');
    expect(ring()).toHaveAttribute('data-glide');
    return getComputedStyle(ring()).transitionDuration.split(', ');
  }

  it('glides at the base duration by default', async () => {
    expect(await glideDurations()).toEqual(['0.1s', '0.15s', '0.15s', '0.15s', '0.15s']);
  });

  it('takes the glide duration from --cl-otp-ring-duration', async () => {
    expect(await glideDurations('0s')).toEqual(['0.1s', '0s', '0s', '0s', '0s']);
  });
});

describe('Otp focus ring glide', () => {
  function setup(defaultValue = '') {
    render(
      <>
        <button type='button'>Before</button>
        <Otp
          maxLength={4}
          aria-label='Code'
          defaultValue={defaultValue}
        />
      </>,
    );
    return screen.getByRole('textbox', { name: 'Code' });
  }

  it.each([
    ['a character is typed', '1'],
    ['Backspace is pressed', '{Backspace}'],
    ['an arrow key is pressed', '{ArrowLeft}'],
  ])('glides when %s', async (_, keys) => {
    setup('12');
    await userEvent.click(slots()[1], { force: true });
    await userEvent.keyboard(keys);
    expect(ring()).toHaveAttribute('data-glide');
  });

  it('outlines every slot and snaps when the whole code is selected and deleted', async () => {
    const field = setup('1234');
    await userEvent.click(slots()[3], { force: true });
    act(() => {
      field.setSelectionRange(0, 4);
    });
    await expect.poll(() => slots().every(slot => slot.hasAttribute('data-active'))).toBe(true);
    expect(ring()).not.toHaveAttribute('data-visible');
    await userEvent.keyboard('{Delete}');
    await expect.poll(() => field.value).toBe('');
    expect(ring()).not.toHaveAttribute('data-glide');
  });

  it('snaps on a click after typing', async () => {
    setup();
    await userEvent.click(slots()[0], { force: true });
    await userEvent.keyboard('12');
    await userEvent.click(slots()[0], { force: true });
    expect(ring()).not.toHaveAttribute('data-glide');
  });

  it('snaps when focus leaves and comes back after typing', async () => {
    const field = setup();
    await userEvent.click(slots()[0], { force: true });
    await userEvent.keyboard('12');
    await userEvent.click(screen.getByRole('button', { name: 'Before' }));
    expect(ring()).not.toHaveAttribute('data-glide');
    await userEvent.tab();
    expect(field).toHaveFocus();
    expect(ring()).not.toHaveAttribute('data-glide');
  });

  it('types and pastes across the group dash as one code', async () => {
    const onValueChange = vi.fn();
    render(
      <Otp
        maxLength={8}
        groupSize={4}
        pattern='letters'
        onValueChange={onValueChange}
        aria-label='Device code'
      />,
    );
    await userEvent.click(slots()[0], { force: true });
    await userEvent.keyboard('BCDFG');
    await expect.poll(() => slots()[4].textContent).toBe('G');
    await userEvent.keyboard('{Backspace}{Backspace}');
    await expect.poll(() => onValueChange.mock.lastCall?.[0]).toBe('BCD');
  });

  it('moves with the arrows left to right on a right-to-left page', async () => {
    render(
      <DirectionProvider direction='rtl'>
        <Otp
          maxLength={4}
          aria-label='Code'
          defaultValue='12'
        />
      </DirectionProvider>,
    );
    await userEvent.click(slots()[0], { force: true });
    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(() => slots()[1].hasAttribute('data-active')).toBe(true);
    await userEvent.keyboard('{ArrowLeft}');
    await expect.poll(() => slots()[0].hasAttribute('data-active')).toBe(true);
  });
});
