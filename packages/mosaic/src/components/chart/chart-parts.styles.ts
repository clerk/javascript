import * as stylex from '@stylexjs/stylex';

import { colorVars, durationVars, easingVars, radiusVars, shadowVars, space } from '../../tokens.stylex';

export const partStyles = stylex.create({
  gridLine: {
    stroke: colorVars['--cl-color-border'],
    strokeDasharray: '1 3',
    strokeLinecap: 'round',
    strokeWidth: 1,
  },
  tick: {
    fill: {
      default: colorVars['--cl-color-foreground-secondary'],
      ':where([data-active])': colorVars['--cl-color-foreground'],
    },
    fontVariantNumeric: 'tabular-nums',
  },
  selection: {
    borderRadius: radiusVars['--cl-radius-md'],
  },
  activatable: {
    cursor: 'pointer',
  },
  tooltip: {
    padding: space['3'],
    borderRadius: radiusVars['--cl-radius-lg'],
    backgroundColor: colorVars['--cl-color-surface'],
    boxShadow: shadowVars['--cl-shadow-md'],
    color: colorVars['--cl-color-foreground'],
    opacity: {
      default: 1,
      ':where([data-starting-style], [data-ending-style])': 0,
    },
    transitionDuration: {
      default: durationVars['--cl-duration-fast'],
      ':where([data-moving])': `${durationVars['--cl-duration-fast']}, ${durationVars['--cl-duration-slow']}, ${durationVars['--cl-duration-slow']}`,
    },
    transitionProperty: {
      default: 'opacity',
      ':where([data-moving])': 'opacity, top, left',
      '@media (prefers-reduced-motion: reduce)': {
        default: 'opacity',
        ':where([data-moving])': 'opacity',
      },
    },
    transitionTimingFunction: {
      default: easingVars['--cl-ease-enter'],
      ':where([data-ending-style])': easingVars['--cl-ease-exit'],
    },
    zIndex: 10,
  },
});

/** Bars stand on their zero line. Under a line chart it stays quiet, so it does not read as a series. */
export const yLineStyles = stylex.create({
  bar: {
    stroke: colorVars['--cl-color-foreground'],
    strokeWidth: 2,
  },
  line: {
    // Opaque, so the dotted grid line under it stays hidden.
    stroke: colorVars['--cl-color-foreground-disabled'],
    strokeWidth: 1,
  },
});

/** A band over a bar's category. A point has no width, so a line chart draws a rule through it. */
export const cursorStyles = stylex.create({
  bar: {
    borderRadius: radiusVars['--cl-radius-sm'],
    backgroundColor: colorVars['--cl-color-neutral-alpha-200'],
  },
  line: {
    // eslint-disable-next-line mosaic/no-physical-properties -- The cursor follows physical chart x coordinates rather than text direction.
    borderLeftColor: colorVars['--cl-color-border'],
    // eslint-disable-next-line mosaic/no-physical-properties -- The cursor follows physical chart x coordinates rather than text direction.
    borderLeftStyle: 'solid',
    // eslint-disable-next-line mosaic/no-physical-properties -- The cursor follows physical chart x coordinates rather than text direction.
    borderLeftWidth: 1,
    // eslint-disable-next-line mosaic/no-physical-properties, mosaic/use-style-tokens -- Center the one-pixel cursor on its physical chart x coordinate with a half-pixel offset.
    marginLeft: '-0.5px',
  },
});
