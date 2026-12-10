import * as stylex from '@stylexjs/stylex';

// The chart palette, named by slot rather than hue so an override never makes a name wrong. Each
// slot mixes `--cl-color-neutral` into `--cl-color-surface`, like every other gray in Mosaic, so a
// retinted neutral retints the chart. Slot 1 is darkest in light mode and lightest in dark mode,
// and each slot steps toward the surface. It lives beside the chart rather than in
// `tokens.stylex.ts` so it ships in `chart.css`, not `styles.css`.
const neutralMix = (light: number, dark: number) =>
  `light-dark(color-mix(in oklab, var(--cl-color-neutral) ${light}%, var(--cl-color-surface)), color-mix(in oklab, var(--cl-color-neutral) ${dark}%, var(--cl-color-surface)))`;

export const chartColorVars = stylex.defineVars({
  '--cl-color-chart-1': neutralMix(84, 84),
  '--cl-color-chart-2': neutralMix(66, 66),
  '--cl-color-chart-3': neutralMix(50, 50),
  '--cl-color-chart-4': neutralMix(36, 36),
  '--cl-color-chart-5': neutralMix(24, 24),
  '--cl-color-chart-6': neutralMix(12, 12),
});
