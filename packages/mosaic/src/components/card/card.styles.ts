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
import { cardMediaMarker } from './card.markers.stylex';

const compactCard = '@container card (max-width: 20rem)' as const;

const narrowCard = '@container card (max-width: 24rem)' as const;

const INSET_INLINE = {
  default: 'var(--_cl-card-inset)',
  [narrowCard]: `min(var(--_cl-card-inset), ${space['5']})`,
};
const GAP = 'var(--_cl-card-gap)';
const HALF_GAP = 'calc(var(--_cl-card-gap) / 2)';
const EDGE = 'calc(var(--_cl-card-inset) - var(--_cl-card-gap) / 2)';

export const root = stylex.create({
  base: {
    '--_cl-card-edge': EDGE,
    '--_cl-card-inset': 'var(--_cl-card-density-inset)',
    color: colorVars['--cl-color-foreground'],
    containerName: 'card',
    containerType: 'inline-size',
    display: 'flex',
    flexDirection: 'column',
    paddingBlockStart: 'var(--_cl-card-edge)',
    maxWidth: '100%',
  },
  fixedHeight: {
    '--_cl-card-flow-height': '100%',
    '--_cl-card-flow-min-height': 'min-content',
    height: '100%',
    overflowY: 'auto',
  },
  end: {
    paddingBlockEnd: 'var(--_cl-card-edge)',
  },
  card: {
    borderRadius: radiusVars['--cl-radius-xl'],
    overflow: 'hidden',
    backgroundColor: colorVars['--cl-color-surface'],
    boxShadow: shadowVars['--cl-shadow-lg'],
  },
  flush: {
    borderRadius: radiusVars['--cl-radius-xl'],
    overflow: 'visible',
    backgroundColor: 'transparent',
    boxShadow: 'none',
  },
  overlay: {
    borderRadius: radiusVars['--cl-radius-xl'],
    overflow: 'hidden',
    backgroundColor: colorVars['--cl-color-surface'],
    boxShadow: shadowVars['--cl-shadow-lg'],
  },
});

// The outermost card takes what the box around it publishes: a sheet's popup paints the shape and
// has the card only fill it. `minWidth` rather than `width`, so it beats the size's fixed width.
export const surface = stylex.create({
  root: {
    boxShadow: `var(--_cl-surface-shadow, ${shadowVars['--cl-shadow-lg']})`,
    minWidth: 'var(--_cl-surface-min-width, auto)',
  },
});

export const density = stylex.create({
  default: {
    '--_cl-card-density-inset': space['5'],
    '--_cl-card-gap': space['4'],
    '--_cl-card-header-gap': space['0.5'],
  },
  relaxed: {
    '--_cl-card-density-inset': space['8'],
    '--_cl-card-gap': space['6'],
    '--_cl-card-header-gap': space['1'],
  },
});

export const rootAlign = stylex.create({
  start: { '--_cl-card-justify': 'flex-start', '--_cl-card-text-align': 'start' },
  center: { '--_cl-card-justify': 'center', '--_cl-card-text-align': 'center' },
});

export const flushInset = stylex.create({
  root: { '--_cl-card-inset': '0px', width: 'calc(var(--_cl-card-width) - 2 * var(--_cl-card-density-inset))' },
});

// A fixed `width` capped by `max-width`, not the reverse, so a parent that sizes to its content
// (a dialog popup) takes the card's full width rather than the width of its text.
export const sizes = stylex.create({
  md: { '--_cl-card-width': '26.25rem', width: 'var(--_cl-card-width)' },
  lg: { '--_cl-card-width': '36.25rem', width: 'var(--_cl-card-width)' },
});

const HEADER_ROW_GAP = 'var(--_cl-card-header-gap)';
const CLOSE_BUTTON_RESERVE = `calc(${space['7']} + ${space['1']})`;
const HEADER_INSET = 'var(--_cl-card-header-inset)';
const RESERVED_INSET = `calc(${HEADER_INSET} + ${CLOSE_BUTTON_RESERVE})`;

export const header = stylex.create({
  base: {
    '--_cl-card-header-inset': INSET_INLINE,
    paddingBlock: HALF_GAP,
    paddingInline: HEADER_INSET,
    display: 'flex',
  },
  content: {
    display: 'flex',
    flexDirection: 'column',
    flexGrow: '1',
    overflowWrap: 'anywhere',
    rowGap: HEADER_ROW_GAP,
    minWidth: 0,
  },
  besideCloseButton: {
    paddingInlineEnd: {
      default: RESERVED_INSET,
      [stylex.when.siblingBefore(':where(*)', cardMediaMarker)]: HEADER_INSET,
    },
  },
  centeredBesideCloseButton: {
    paddingInlineStart: {
      default: RESERVED_INSET,
      [stylex.when.siblingBefore(':where(*)', cardMediaMarker)]: HEADER_INSET,
    },
  },
  title: {
    color: colorVars['--cl-color-foreground'],
    fontSize: typeScaleVars['--cl-text-base-size'],
    fontWeight: fontWeightVars['--cl-font-semibold'],
    lineHeight: typeScaleVars['--cl-text-base-leading'],
    textWrap: 'balance',
  },
  description: {
    color: colorVars['--cl-color-foreground-secondary'],
    fontSize: typeScaleVars['--cl-text-sm-size'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    textWrap: 'pretty',
  },
});

export const titleDensity = stylex.create({
  default: {},
  relaxed: {
    fontSize: typeScaleVars['--cl-text-xl-size'],
    lineHeight: typeScaleVars['--cl-text-xl-leading'],
  },
});

export const headerAlign = stylex.create({
  start: {},
  center: {
    textAlign: 'center',
  },
});

export const media = stylex.create({
  base: {
    paddingBlock: HALF_GAP,
    paddingInline: INSET_INLINE,
    display: 'flex',
    justifyContent: 'center',
  },
});

export const banner = stylex.create({
  // A root flex item, not a content grid item: a grid track floors at 0 whatever the margin, so the gap would stay.
  collapse: {
    display: 'grid',
    gridTemplateRows: {
      default: '1fr',
      ':where(:not([data-open]), [data-starting-style])': '0fr',
    },
    maskImage: `linear-gradient(to bottom, transparent, black ${HALF_GAP})`,
    transitionDuration: durationVars['--cl-duration-slow'],
    transitionProperty: {
      default: 'grid-template-rows',
      '@media (prefers-reduced-motion: reduce)': 'none',
    },
    transitionTimingFunction: {
      default: easingVars['--cl-ease-enter'],
      ':where([data-ending-style])': easingVars['--cl-ease-in-out'],
    },
  },
  // No padding (it is the 0fr track's minimum); the span sizes the item to the wrapper, not the re-resolved track.
  clip: {
    overflow: 'clip',
    alignContent: 'end',
    display: 'grid',
    gridRowEnd: 'span 2',
    gridRowStart: '1',
    minHeight: 0,
  },
  surface: {
    marginBlock: HALF_GAP,
    marginInline: INSET_INLINE,
    opacity: {
      default: 1,
      ':where([data-starting-style], [data-ending-style])': 0,
    },
    transitionDelay: {
      default: durationVars['--cl-duration-fast'],
      ':where([data-ending-style])': durationVars['--cl-duration-instant'],
      '@media (prefers-reduced-motion: reduce)': durationVars['--cl-duration-instant'],
    },
    transitionDuration: durationVars['--cl-duration-fast'],
    transitionProperty: 'opacity',
    transitionTimingFunction: {
      default: easingVars['--cl-ease-enter'],
      ':where([data-ending-style])': easingVars['--cl-ease-exit'],
    },
  },
});

export const content = stylex.create({
  scroll: {
    '--_cl-card-flow-height': 'initial',
    '--_cl-card-flow-min-height': 'initial',
    alignContent: 'start',
    flexBasis: 0,
    minHeight: space['16'],
  },
  // A grid rather than a flex column: grid ignores a child's `flex`, so a `fullWidth` button
  // keeps its height instead of collapsing to a zero basis on the block axis.
  base: {
    gap: GAP,
    paddingBlock: HALF_GAP,
    paddingInline: INSET_INLINE,
    display: 'grid',
    flexBasis: 'auto',
    flexGrow: '1',
    flexShrink: '1',
    gridTemplateColumns: 'repeat(1, minmax(0, 1fr))',
  },
});

export const actions = stylex.create({
  divider: {
    borderBlockStartColor: colorVars['--cl-color-border-subtle'],
    borderBlockStartStyle: 'solid',
    borderBlockStartWidth: '1px',
    paddingBlockStart: GAP,
  },
  pinned: { marginBlockStart: 'auto' },
  base: {
    gap: space['2'],
    paddingBlock: `calc(${HALF_GAP} + ${space['0.5']})`,
    paddingInline: INSET_INLINE,
    display: 'flex',
    flexShrink: 0,
    width: '100%',
  },
});

export const actionsLayout = stylex.create({
  column: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
  },
  row: {
    display: { [compactCard]: 'grid', default: 'flex' },
    flexDirection: 'row',
    gridTemplateColumns: { [compactCard]: 'minmax(0, 1fr)', default: null },
  },
  'row-end': {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
});

export const footer = stylex.create({
  base: {
    gap: space['2'],
    paddingBlock: HALF_GAP,
    paddingInline: INSET_INLINE,
    alignItems: 'center',
    display: { [compactCard]: 'grid', default: 'flex' },
    flexDirection: 'row',
    flexShrink: 0,
    gridTemplateColumns: { [compactCard]: 'minmax(0, 1fr)', default: null },
    justifyContent: 'space-between',
    width: '100%',
  },
});

export const footerAlign = stylex.create({
  start: {},
  center: {
    justifyContent: 'center',
    textAlign: 'center',
  },
});

export const branding = stylex.create({
  // Placement only; the mark itself is `Branding`.
  base: {
    paddingBlockStart: 'var(--_cl-card-edge)',
  },
  mark: {
    paddingBlock: space['3'],
    paddingInline: space['6'],
    borderBlockStartColor: colorVars['--cl-color-border-subtle'],
    borderBlockStartStyle: 'solid',
    borderBlockStartWidth: '1px',
    display: 'flex',
    justifyContent: 'center',
  },
  flush: {
    borderBlockStartWidth: 0,
    paddingBlockStart: HALF_GAP,
  },
});
