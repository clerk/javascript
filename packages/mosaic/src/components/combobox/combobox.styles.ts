import * as stylex from '@stylexjs/stylex';

import {
  colorVars,
  durationVars,
  easingVars,
  fontFamilyVars,
  radiusVars,
  shadowVars,
  space,
  typeScaleVars,
} from '../../tokens.stylex';
import { inputGroupScope } from '../input-group/input-group.markers.stylex';
import { selectAllScope } from './combobox.markers.stylex';

const popupRadius = radiusVars['--cl-radius-xl'];
const inset = space['1.5'];
const chipsPadding = `max(0px, calc((var(--_cl-input-group-height) - 2px - ${space['6']}) / 2))`;
const itemRadius = `max(0px, calc(${popupRadius} - ${inset}))`;

export const styles = stylex.create({
  positioner: {
    outline: 'none',
  },
  popup: {
    borderRadius: popupRadius,
    outline: 'none',
    overflow: 'hidden',
    backgroundColor: colorVars['--cl-color-surface'],
    boxShadow: shadowVars['--cl-shadow-md'],
    color: colorVars['--cl-color-foreground'],
    opacity: {
      default: 1,
      ':where([data-ending-style], [data-starting-style])': 0,
    },
    // The reduced-motion scale value goes too, or the exit snaps out of 96%.
    scale: {
      default: 1,
      ':where([data-ending-style], [data-starting-style])': 0.96,
      '@media (prefers-reduced-motion: reduce)': {
        default: 1,
        ':where([data-ending-style], [data-starting-style])': 1,
      },
    },
    transformOrigin: 'var(--cl-transform-origin)',
    transitionDuration: {
      default: `${durationVars['--cl-duration-fast']}, ${durationVars['--cl-duration-base']}`,
      ':where([data-ending-style])': durationVars['--cl-duration-fast'],
    },
    transitionProperty: {
      default: 'opacity, scale',
      '@media (prefers-reduced-motion: reduce)': 'opacity',
    },
    transitionTimingFunction: {
      default: `${easingVars['--cl-ease-enter']}, ${easingVars['--cl-ease-default']}`,
      ':where([data-ending-style])': easingVars['--cl-ease-exit'],
    },
    maxHeight: 'var(--cl-available-height)',
    minWidth: '12.5rem',
  },
  viewport: {
    padding: inset,
    gap: space['0.5'],
    display: 'flex',
    flexDirection: 'column',
    maxHeight: '16rem',
  },
  list: {
    padding: inset,
    gap: space['0.5'],
    display: 'flex',
    flexDirection: 'column',
    maxHeight: '16rem',
  },
  item: {
    borderRadius: itemRadius,
    outline: {
      default: 'none',
      '@media (forced-colors: active)': {
        default: null,
        ':is([data-active])': '2px solid CanvasText',
      },
    },
  },
  empty: {
    paddingBlock: {
      default: space['6'],
      ':empty': 0,
    },
    paddingInline: {
      default: space['3'],
      ':empty': 0,
    },
    color: colorVars['--cl-color-foreground-secondary'],
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    fontSize: typeScaleVars['--cl-text-sm-size'],
    position: {
      default: null,
      ':empty': 'absolute',
    },
    textAlign: 'center',
  },
  chips: {
    gap: space['1'],
    flexWrap: 'wrap',
    paddingBlockEnd: chipsPadding,
    paddingBlockStart: chipsPadding,
    paddingInlineEnd: chipsPadding,
    paddingInlineStart: chipsPadding,
    height: 'auto',
    minHeight: 'var(--_cl-input-group-height)',
  },
  chipsInput: {
    paddingInline: space['1'],
    flexBasis: '8ch',
    minInlineSize: '12ch',
    height: space['6'],
  },
  detail: {
    color: colorVars['--cl-color-foreground-secondary'],
    flexShrink: 0,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
});

export const trigger = stylex.create({
  base: {
    backgroundColor: 'transparent',
    color: {
      default: colorVars['--cl-color-input-placeholder'],
      '@media (hover: hover)': {
        default: null,
        [stylex.when.ancestor(':hover', inputGroupScope)]: colorVars['--cl-color-foreground'],
      },
    },
  },
  clear: {
    color: {
      default: colorVars['--cl-color-input-placeholder'],
      '@media (hover: hover)': {
        default: null,
        ':not([data-disabled]):hover': colorVars['--cl-color-foreground'],
      },
    },
    marginInlineEnd: `calc(-1 * ${space['2']})`,
    width: space['5.5'],
  },
});

export const separator = stylex.create({
  base: {
    marginBlock: space['0.5'],
    marginInline: `calc(-1 * ${inset})`,
    backgroundColor: colorVars['--cl-color-border-subtle'],
    blockSize: '1px',
    flexShrink: 0,
  },
});

export const selectAllIndicator = stylex.create({
  checked: {
    display: {
      default: 'inline-block',
      [stylex.when.ancestor('[data-indeterminate]', selectAllScope)]: 'none',
    },
    visibility: {
      default: 'hidden',
      [stylex.when.ancestor('[data-checked]', selectAllScope)]: 'visible',
    },
  },
  indeterminate: {
    display: {
      default: 'none',
      [stylex.when.ancestor('[data-indeterminate]', selectAllScope)]: 'inline-block',
    },
    visibility: 'visible',
  },
});
