import * as stylex from '@stylexjs/stylex';

import { colorVars, radiusVars, space } from '../../../tokens.stylex';

const mark = 'var(--_cl-chart-mark)';

export const barStyles = stylex.create({
  bars: {
    pointerEvents: 'none',
    zIndex: 1,
  },
  bar: {
    color: {
      default: mark,
      ':where([data-inactive])': `color-mix(in oklab, ${mark} 40%, ${colorVars['--cl-color-surface']})`,
      ':where([data-projection])': `color-mix(in oklab, ${colorVars['--cl-color-neutral']} 8%, ${colorVars['--cl-color-surface']})`,
    },
    rowGap: space['0.5'],
    // eslint-disable-next-line mosaic/use-style-tokens -- Preserve the smaller baseline corners of chart bars; no radius token matches this value.
    borderBottomLeftRadius: '2px',
    // eslint-disable-next-line mosaic/use-style-tokens -- Preserve the smaller baseline corners of chart bars; no radius token matches this value.
    borderBottomRightRadius: '2px',
    borderTopLeftRadius: radiusVars['--cl-radius-sm'],
    borderTopRightRadius: radiusVars['--cl-radius-sm'],
    maxWidth: space['8'],
  },
  projectionOutline: {
    stroke: colorVars['--cl-color-foreground-secondary'],
    strokeDasharray: '3 3',
    strokeWidth: 1,
  },
});
