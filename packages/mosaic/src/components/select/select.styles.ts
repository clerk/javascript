import * as stylex from '@stylexjs/stylex';

import {
  colorVars,
  durationVars,
  easingVars,
  fontWeightVars,
  radiusVars,
  shadowVars,
  space,
} from '../../tokens.stylex';
import { selectAllScope } from './select.markers.stylex';

const popupRadius = radiusVars['--cl-radius-xl'];
const inset = space['1.5'];
const itemRadius = `max(0px, calc(${popupRadius} - ${inset}))`;

// With `alignItemWithTrigger` the selected option's box lands over the trigger's, so the two
// boxes must inset their text and trailing icon identically: the trigger is a `md` Button (32px,
// 1px border, 11px start and end padding, sm text), and the option gets the same 12px from the
// viewport's 6px padding and its own 6px padding, on both the text and the icon's edge, at the
// same 32px height.

// eslint-disable-next-line mosaic/use-style-tokens -- Preserve the existing control hover border; no current color token has this value.
const hoverBorderColor = 'light-dark(#bebebe, #525252)';

export const trigger = stylex.create({
  composed: { gap: space['2'] },
  media: { '--_cl-icon-color': 'currentColor', alignSelf: 'center' },
  base: {
    '--_cl-icon-color': {
      default: colorVars['--cl-color-foreground-secondary'],
      '@media (hover: hover)': {
        default: null,
        ':not([data-disabled]):hover': colorVars['--cl-color-foreground'],
      },
    },
    paddingInlineEnd: `calc(${space['3']} - 1px)`,
    paddingInlineStart: `calc(${space['3']} - 1px)`,
  },
});

export const triggerVariant = stylex.create({
  outline: {
    borderColor: {
      default: colorVars['--cl-color-border'],
      '@media (hover: hover)': {
        default: null,
        ':not([data-disabled]):hover:not(:active):not([data-open])': hoverBorderColor,
      },
    },
    backgroundColor: {
      default: 'transparent',
      ':not([data-disabled]):active': colorVars['--cl-color-neutral-alpha-200'],
      ':not([data-disabled])[data-open]': colorVars['--cl-color-neutral-alpha-200'],
    },
  },
  ghost: {},
});

export const value = stylex.create({
  base: {
    flexGrow: 1,
    fontWeight: fontWeightVars['--cl-font-normal'],
    textAlign: 'start',
    minWidth: 0,
  },
});

export const positioner = stylex.create({
  base: {
    outline: 'none',
  },
});

export const popup = stylex.create({
  base: {
    borderRadius: popupRadius,
    outline: 'none',
    backgroundColor: colorVars['--cl-color-surface'],
    boxShadow: shadowVars['--cl-shadow-md'],
    color: colorVars['--cl-color-foreground'],
    opacity: {
      default: 1,
      ':where([data-starting-style], [data-ending-style])': 0,
    },
    transitionDuration: {
      default: `${durationVars['--cl-duration-fast']}, ${durationVars['--cl-duration-base']}`,
      ':where([data-ending-style])': durationVars['--cl-duration-fast'],
    },
    transitionProperty: 'opacity',
    transitionTimingFunction: {
      default: `${easingVars['--cl-ease-enter']}, ${easingVars['--cl-ease-default']}`,
      ':where([data-ending-style])': easingVars['--cl-ease-exit'],
    },
    maxHeight: 'var(--cl-available-height)',
    maxWidth: 'min(18rem, calc(100vw - 2rem))',
    // Never narrower than the trigger, or the trigger's chevron shows from under the overlay.
    minWidth: 'var(--cl-anchor-width, 10rem)',
  },
  scale: {
    scale: {
      default: 1,
      ':where([data-starting-style], [data-ending-style])': 0.96,
      '@media (prefers-reduced-motion: reduce)': {
        default: 1,
        ':where([data-starting-style], [data-ending-style])': 1,
      },
    },
    transformOrigin: 'var(--cl-anchor-origin, center)',
    transitionProperty: {
      default: 'opacity, scale',
      '@media (prefers-reduced-motion: reduce)': 'opacity',
    },
  },
});

export const viewport = stylex.create({
  base: {
    padding: inset,
    gap: space['0.5'],
    display: 'flex',
    flexDirection: 'column',
  },
});

export const item = stylex.create({
  base: {
    borderRadius: itemRadius,
    borderStyle: 'none',
    outline: 'none',
    outlineOffset: 0,
  },
  described: {
    paddingBlock: space['2'],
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
