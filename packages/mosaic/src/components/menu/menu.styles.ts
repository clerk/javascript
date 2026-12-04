import * as stylex from '@stylexjs/stylex';

import { colorVars, durationVars, easingVars, radiusVars, shadowVars, space } from '../../tokens.stylex';
import { menuIndicatorScope } from './menu.markers.stylex';

const popupRadius = radiusVars['--cl-radius-xl'];
const inset = space['1.5'];
const itemRadius = `max(0px, calc(${popupRadius} - ${inset}))`;

// Positioning is applied inline by the headless positioner; this only clears the
// focus outline it receives. No z-index: the portalled, fixed positioner already
// paints above page content, and consumers own their own stacking order.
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
    // The reduced-motion scale value goes too, or the exit snaps out of 96%.
    scale: {
      default: 1,
      ':where([data-starting-style], [data-ending-style])': 0.96,
      '@media (prefers-reduced-motion: reduce)': {
        default: 1,
        ':where([data-starting-style], [data-ending-style])': 1,
      },
    },
    // `--cl-transform-origin` is set on the positioner by the headless `cssVars`
    // middleware, so the popup scales out of the edge nearest its trigger.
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
    // Capped, or the popup grows to whatever its longest item says and `Menu.Label` never
    // reaches the width it has to truncate at.
    maxWidth: 'min(18rem, calc(100vw - 2rem))',
    minWidth: '12.5rem',
  },
});

// The popup supplies the chrome and the height cap; this scrolls inside it. They cannot be
// one element: `scrollAreaViewport()` carries a `mask-image` for the fade, and a mask clips
// the element's whole rendering — so on the popup it would eat the background and the drop
// shadow along with the overflowing rows. Same split the Dialog panel makes.
export const viewport = stylex.create({
  base: {
    // The inset belongs to the scrolling box, not the popup: `Menu.Separator` bleeds through it
    // with a negative margin, and from inside a viewport that clips its inline axis a bleed past
    // the popup's own padding would be cut off instead.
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

  negative: {
    backgroundColor: {
      default: 'transparent',
      ':is([data-active])': colorVars['--cl-color-negative-alpha-200'],
      '@media (hover: hover)': {
        ':hover:not(:disabled, [data-disabled], [aria-disabled="true"])': colorVars['--cl-color-negative-alpha-200'],
      },
    },
    color: colorVars['--cl-color-negative'],
  },
});

export const indicator = stylex.create({
  base: {
    '--_cl-icon-color': colorVars['--cl-color-foreground-secondary'],
  },
  check: {
    visibility: {
      default: 'hidden',
      [stylex.when.ancestor('[data-checked]', menuIndicatorScope)]: 'visible',
    },
  },
});

export const radioGroup = stylex.create({
  base: {
    gap: space['0.5'],
    display: 'flex',
    flexDirection: 'column',
  },
});

export const separator = stylex.create({
  base: {
    // Full-bleed across the popup: cancel the viewport's inline padding.
    marginBlock: space['0.5'],
    marginInline: `calc(-1 * ${inset})`,
    backgroundColor: colorVars['--cl-color-border-subtle'],
    blockSize: '1px',
    flexShrink: 0,
  },
});
