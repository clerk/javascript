import * as stylex from '@stylexjs/stylex';

import { colorVars } from '../../../tokens.stylex';

const mark = 'var(--_cl-chart-mark)';

export const lineStyles = stylex.create({
  lines: {
    zIndex: 1,
  },
  zeroLine: {
    // Opaque, so the dotted grid line under it stays hidden.
    stroke: colorVars['--cl-color-foreground-disabled'],
    strokeWidth: 1,
  },
  line: {
    stroke: mark,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    strokeWidth: 1.5,
  },
  dashed: {
    strokeDasharray: '2 4',
  },
  dot: {
    fill: mark,
    stroke: 'none',
  },
  color: (color: string) => ({ '--_cl-chart-mark': color }),
});
