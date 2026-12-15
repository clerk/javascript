import * as stylex from '@stylexjs/stylex';

import { colorVars, radiusVars, space } from '../../../tokens.stylex';

const mark = 'var(--_cl-chart-mark)';

export const barStyles = stylex.create({
  bars: {
    pointerEvents: 'none',
    zIndex: 1,
  },
  bar: {
    // eslint-disable-next-line mosaic/use-style-tokens -- Preserve the smaller baseline corners of chart bars; no radius token matches this value.
    borderEndEndRadius: '2px',
    // eslint-disable-next-line mosaic/use-style-tokens -- Preserve the smaller baseline corners of chart bars; no radius token matches this value.
    borderEndStartRadius: '2px',
    borderStartEndRadius: radiusVars['--cl-radius-sm'],
    borderStartStartRadius: radiusVars['--cl-radius-sm'],
    color: {
      default: mark,
      ':where([data-inactive])': `color-mix(in oklab, ${mark} 40%, ${colorVars['--cl-color-surface']})`,
      ':where([data-projection])': `color-mix(in oklab, ${colorVars['--cl-color-neutral']} 8%, ${colorVars['--cl-color-surface']})`,
    },
    rowGap: space['0.5'],
    maxWidth: space['8'],
  },
  projectionOutline: {
    stroke: colorVars['--cl-color-foreground-secondary'],
    strokeDasharray: '3 3',
    strokeWidth: 1,
  },
});
