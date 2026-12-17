import { cleanup, render, screen } from '@testing-library/react';
import type {} from '@vitest/browser-playwright';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp, userEvent } from 'vitest/browser';

import { Item } from '../../components/item';
import { SwitcherItem } from '../../components/switcher/switcher-item';

afterEach(() => cleanup());

describe('Interactive row pressed fills', () => {
  it.each([
    ['Item', Item.Root],
    ['SwitcherItem', SwitcherItem],
  ])('keeps the %s pressed fill while hovered', async (name, Row) => {
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false });
    render(<Row render={<button type='button' />}>{name}</Row>);
    const row = screen.getByRole('button', { name });
    row.style.setProperty('--cl-color-neutral-alpha-100', 'rgb(220, 220, 220)');
    row.style.setProperty('--cl-color-neutral-alpha-200', 'rgb(180, 180, 180)');
    expect(matchMedia('(hover: hover)').matches).toBe(true);
    await userEvent.hover(row);
    expect(getComputedStyle(row).backgroundColor).toBe('rgb(220, 220, 220)');
    row.focus();
    await userEvent.keyboard('[Space>]');
    try {
      expect(row.matches(':hover:active')).toBe(true);
      expect(getComputedStyle(row).backgroundColor).toBe('rgb(180, 180, 180)');
    } finally {
      await userEvent.keyboard('[/Space]');
    }
    expect(getComputedStyle(row).backgroundColor).toBe('rgb(220, 220, 220)');
    await userEvent.unhover(row);
    await userEvent.keyboard('[Space>]');
    try {
      expect(row.matches(':hover')).toBe(false);
      expect(row.matches(':active')).toBe(true);
      expect(getComputedStyle(row).backgroundColor).toBe('rgb(180, 180, 180)');
    } finally {
      await userEvent.keyboard('[/Space]');
    }
  });
});
