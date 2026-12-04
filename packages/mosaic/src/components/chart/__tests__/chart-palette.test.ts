import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const tokens = readFileSync(resolve(import.meta.dirname, '../chart.vars.stylex.ts'), 'utf8');
const SLOT = /'--cl-color-chart-(\d+)': neutralMix\((\d+), (\d+)\)/g;
const slots = [...tokens.matchAll(SLOT)].map(([, slot, light, dark]) => ({
  slot: Number(slot),
  share: { light: Number(light) / 100, dark: Number(dark) / 100 },
}));

type Mode = 'light' | 'dark';

// OKLab lightness of `--cl-color-surface` and `--cl-color-neutral` in `tokens.stylex.ts`. The dark
// surface mixes 5% of the white neutral into the 0.16 page.
const SURFACE: Record<Mode, number> = { light: 1, dark: 0.95 * 0.16 + 0.05 };
const NEUTRAL: Record<Mode, number> = { light: 0, dark: 1 };
const DARK_PAGE = 0.16;

const lightness = (mode: Mode, share: number) => SURFACE[mode] + (NEUTRAL[mode] - SURFACE[mode]) * share;

// A gray's relative luminance is its OKLab lightness cubed.
function contrast(first: number, second: number) {
  const [high, low] = [first ** 3, second ** 3].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

describe('chart palette tokens', () => {
  it('defines six slots, in order, each mixing the neutral into the surface', () => {
    expect(slots.map(({ slot }) => slot)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it.each<Mode>(['light', 'dark'])(
    'steps each %s slot from the neutral toward the surface, at least 9 lightness points apart',
    mode => {
      const towardSurface = SURFACE[mode] > NEUTRAL[mode] ? 100 : -100;
      const steps = slots.slice(1).map(({ share }, index) => {
        const previous = lightness(mode, slots[index].share[mode]);
        return Math.round((lightness(mode, share[mode]) - previous) * towardSurface * 10) / 10;
      });
      expect(
        steps.every(step => step >= 9),
        `steps toward the surface: ${steps.join(', ')}`,
      ).toBe(true);
    },
  );

  // Stacked segments sit side by side, so neighboring slots need clear steps more than every slot
  // needs 3:1. The tooltip, the legend and the keyboard announcements carry the later slots' values.
  it.each<[Mode, number]>([
    ['light', SURFACE.light],
    ['dark', SURFACE.dark],
    ['dark', DARK_PAGE],
  ])('keeps slots 1 to 3 at 3:1 or more against %s lightness %f', (mode, background) => {
    const ratios = slots.slice(0, 3).map(({ share }) => contrast(lightness(mode, share[mode]), background));
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(3);
  });
});
