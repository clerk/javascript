import * as stylex from '@stylexjs/stylex';

import {
  colorVars,
  durationVars,
  easingVars,
  fontWeightVars,
  radiusVars,
  shadowVars,
  space,
  typeScaleVars,
} from '../../tokens.stylex';

const barRadius = radiusVars['--cl-radius-lg'];
const inset = space['1'];

export const styles = stylex.create({
  positioner: {
    pointerEvents: 'none',
    maxWidth: `calc(100vw - 2 * ${space['4']})`,
    width: 'max-content',
  },
  items: {
    display: 'contents',
  },
  action: {
    maxWidth: '100%',
    minWidth: 0,
  },
  destructive: {
    '--_cl-icon-color': colorVars['--cl-color-negative'],
  },
  bar: {
    '--_cl-button-radius': `max(0px, calc(${barRadius} - ${inset}))`,
    borderRadius: barRadius,
    gap: space['1'],
    paddingBlock: inset,
    paddingInline: inset,
    alignItems: 'center',
    backgroundColor: colorVars['--cl-color-surface'],
    boxShadow: shadowVars['--cl-shadow-lg'],
    display: 'flex',
    flexShrink: 0,
    flexWrap: 'wrap',
    minBlockSize: space['10'],
    opacity: {
      default: 1,
      ':where([data-starting-style], [data-ending-style])': 0,
    },
    pointerEvents: {
      default: 'auto',
      ':where([data-ending-style])': 'none',
    },
    transform: {
      default: 'translateY(0)',
      ':where([data-starting-style], [data-ending-style])': 'translateY(0.25rem)',
      '@media (prefers-reduced-motion: reduce)': {
        default: 'translateY(0)',
        ':where([data-starting-style], [data-ending-style])': 'translateY(0)',
      },
    },
    transitionDuration: {
      default: `${durationVars['--cl-duration-fast']}, ${durationVars['--cl-duration-base']}`,
      ':where([data-ending-style])': durationVars['--cl-duration-fast'],
    },
    transitionProperty: {
      default: 'opacity, transform',
      '@media (prefers-reduced-motion: reduce)': 'opacity',
    },
    transitionTimingFunction: {
      default: easingVars['--cl-ease-enter'],
      ':where([data-ending-style])': easingVars['--cl-ease-exit'],
    },
    maxWidth: '100%',
  },
  count: {
    paddingInline: space['2'],
    color: colorVars['--cl-color-foreground'],
    fontSize: typeScaleVars['--cl-text-sm-size'],
    fontWeight: fontWeightVars['--cl-font-medium'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    overflowWrap: 'anywhere',
    maxWidth: '100%',
    minWidth: 0,
  },
  separator: {
    marginBlock: space['1'],
    marginInline: space['0.5'],
    alignSelf: 'stretch',
    backgroundColor: colorVars['--cl-color-border-subtle'],
    width: '1px',
  },
});
