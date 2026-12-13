import { act, cleanup, render, screen } from '@testing-library/react';
import type {} from '@vitest/browser-playwright';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cdp, userEvent } from 'vitest/browser';

import { DirectionProvider } from '../../../primitives/direction-provider';
import { Otp } from '../otp';

afterEach(() => cleanup());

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
    return screen.getByRole<HTMLInputElement>('textbox', { name: 'Code' });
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

describe('Otp active slot', () => {
  afterEach(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] });
  });

  function setup(defaultValue = '') {
    render(
      <Otp
        maxLength={4}
        aria-label='Code'
        defaultValue={defaultValue}
      />,
    );
    return screen.getByRole<HTMLInputElement>('textbox', { name: 'Code' });
  }

  it('draws a caret in the empty slot that takes the next character', async () => {
    const field = setup('1');
    act(() => field.focus());
    await expect.poll(() => slots()[1].hasAttribute('data-fake-caret')).toBe(true);
    expect(getComputedStyle(slots()[1], '::after').content).toBe('""');
    expect(getComputedStyle(slots()[0], '::after').content).toBe('none');
    expect(getComputedStyle(slots()[2], '::after').content).toBe('none');
  });

  it('outlines the active slot in forced-colors mode', async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
    const field = setup('12');
    act(() => field.focus());
    await expect.poll(() => slots()[2].hasAttribute('data-active')).toBe(true);
    expect(getComputedStyle(slots()[2]).outlineStyle).not.toBe('none');
    expect(getComputedStyle(slots()[0]).outlineStyle).toBe('none');
  });
});
