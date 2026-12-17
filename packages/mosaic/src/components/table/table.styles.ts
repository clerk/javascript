import * as stylex from '@stylexjs/stylex';

import {
  colorVars,
  durationVars,
  easingVars,
  focusVars,
  fontWeightVars,
  radiusVars,
  scrollFadeVars,
  shadowVars,
  space,
  typeScaleVars,
} from '../../tokens.stylex';
import { tableStateMarker } from './table.markers.stylex';

const surface = 'var(--_cl-table-surface)';
const tint = 'var(--_cl-table-row-tint)';

const fadeRight = `linear-gradient(to right, ${tint}, transparent), linear-gradient(to right, ${surface}, transparent)`;
const fadeLeft = `linear-gradient(to left, ${tint}, transparent), linear-gradient(to left, ${surface}, transparent)`;

export const styles = stylex.create({
  toolbar: {
    gap: space['4'],
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  search: { maxWidth: '100%', width: '17rem' },
  noWrap: { whiteSpace: 'nowrap' },
  shell: {
    borderColor: colorVars['--cl-color-border-subtle'],
    borderRadius: radiusVars['--cl-radius-xl'],
    borderStyle: 'solid',
    borderWidth: '1px',
    overflow: 'hidden',
    backgroundColor: colorVars['--cl-color-surface'],
    width: '100%',
  },
  viewport: {
    '--_cl-scroll-area-fade-end': { default: null, ':has([data-sticky="end"])': '0px' },
    '--_cl-scroll-area-fade-start': { default: null, ':has([data-sticky="start"])': '0px' },
    containerType: { default: null, ':has(.cl-table-empty)': 'inline-size' },
    overscrollBehaviorX: 'none',
  },
  table: {
    '--_cl-table-row-tint': 'transparent',
    '--_cl-table-surface': colorVars['--cl-color-surface'],
    borderCollapse: 'separate',
    borderSpacing: 0,
    isolation: 'isolate',
    textAlign: 'start',
    width: '100%',
  },
  header: {
    '--_cl-table-surface': colorVars['--cl-color-surface-subtle'],
    backgroundColor: colorVars['--cl-color-surface-subtle'],
  },
  body: {
    position: { default: null, ':has(> [data-drag-preview])': 'relative' },
    '::after': {
      borderRadius: radiusVars['--cl-radius-lg'],
      insetInline: space['1.5'],
      backgroundColor: colorVars['--cl-color-surface'],
      boxShadow: `0 0 0 1px ${colorVars['--cl-color-border']}, ${shadowVars['--cl-shadow-lg']}`,
      content: { default: null, ':has(> [data-drag-preview])': '""' },
      insetBlockStart: space['1'],
      pointerEvents: 'none',
      position: 'absolute',
      translate: '0 var(--cl-drag-offset)',
      zIndex: 2,
      height: `calc(var(--cl-drag-height) - ${space['2']})`,
    },
    '::before': {
      insetInline: 0,
      backgroundColor: {
        default: colorVars['--cl-color-brand-alpha-300'],
        '@media (forced-colors: active)': 'Highlight',
      },
      content: { default: null, ':has(> [data-drag-preview])': '""' },
      forcedColorAdjust: 'none',
      insetBlockStart: 'var(--cl-drop-offset, 0px)',
      pointerEvents: 'none',
      position: 'absolute',
      height: 'var(--cl-drop-height, 0px)',
    },
  },
  row: {
    '--_cl-table-row-tint': {
      default: null,
      ':where([data-selected])': colorVars['--cl-color-neutral-alpha-100'],
      '@media (hover: hover)': {
        default: null,
        ':where([data-actionable]:not([data-selected]):hover:not(:disabled, [data-disabled], [aria-disabled="true"]))':
          colorVars['--cl-color-surface-subtle'],
      },
    },
    '--cl-layout-duration': durationVars['--cl-duration-base'],
    '--cl-layout-easing': easingVars['--cl-ease-enter'],
    backgroundColor: {
      default: null,
      ':where([data-dragging]:not([data-drag-preview]))': colorVars['--cl-color-brand-alpha-200'],
      ':where([data-selected]:not([data-dragging]))': colorVars['--cl-color-neutral-alpha-100'],
      '@media (hover: hover)': {
        default: null,
        ':where([data-actionable]:not([data-selected], [data-dragging]):hover:not(:disabled, [data-disabled], [aria-disabled="true"]))':
          colorVars['--cl-color-surface-subtle'],
      },
    },
    cursor: { default: null, ':where([data-actionable])': 'pointer' },
    position: 'relative',
    transitionDuration: { default: null, ':where([data-drag-shift])': durationVars['--cl-duration-base'] },
    transitionProperty: {
      default: null,
      ':where([data-drag-shift])': 'translate',
      '@media (prefers-reduced-motion: reduce)': { default: null, ':where([data-drag-shift])': 'none' },
    },
    transitionTimingFunction: { default: null, ':where([data-drag-shift])': easingVars['--cl-ease-enter'] },
  },
  column: {
    paddingBlock: space['2.5'],
    paddingInline: space['4'],
    color: colorVars['--cl-color-foreground-secondary'],
    fontSize: typeScaleVars['--cl-text-xs-size'],
    fontWeight: fontWeightVars['--cl-font-medium'],
    lineHeight: typeScaleVars['--cl-text-xs-leading'],
    position: 'relative',
    verticalAlign: 'middle',
    whiteSpace: 'nowrap',
  },
  sortableColumn: {
    color: {
      default: colorVars['--cl-color-foreground-secondary'],
      '@media (hover: hover)': {
        default: null,
        ':hover:not(:disabled, [data-disabled], [aria-disabled="true"])': colorVars['--cl-color-foreground'],
      },
    },
    cursor: 'pointer',
    userSelect: 'none',
  },
  sortLabel: {
    gap: space['1'],
    alignItems: 'center',
    display: 'inline-flex',
  },
  cell: {
    paddingBlock: space['3'],
    paddingInline: space['4'],
    color: colorVars['--cl-color-foreground'],
    fontSize: typeScaleVars['--cl-text-sm-size'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    position: 'relative',
    verticalAlign: 'middle',
  },
  divider: {
    borderBlockStartColor: {
      default: colorVars['--cl-color-border-subtle'],
      [stylex.when.ancestor('[data-drag-preview]', tableStateMarker)]: 'transparent',
    },
    borderBlockStartStyle: 'solid',
    borderBlockStartWidth: '1px',
  },
  dragHandle: {
    borderRadius: radiusVars['--cl-radius-sm'],
    borderWidth: 0,
    alignItems: 'center',
    backgroundColor: {
      default: 'transparent',
      [stylex.when.ancestor('[data-dragging]', tableStateMarker)]: colorVars['--cl-color-brand-subtle'],
      '@media (hover: hover)': {
        default: null,
        ':hover:not(:active):not([data-disabled])': colorVars['--cl-color-neutral-alpha-100'],
      },
    },
    color: {
      default: colorVars['--cl-color-foreground-secondary'],
      [stylex.when.ancestor('[data-dragging]', tableStateMarker)]: colorVars['--cl-color-foreground'],
    },
    cursor: {
      default: 'grab',
      [stylex.when.ancestor('[data-dragging]', tableStateMarker)]: 'grabbing',
      ':where([data-disabled])': 'not-allowed',
    },
    display: 'inline-flex',
    justifyContent: 'center',
    opacity: { default: null, ':where([data-disabled])': 0.5 },
    position: 'relative',
    userSelect: 'none',
    verticalAlign: 'middle',
    height: space['6'],
    width: space['6'],
    '::before': {
      borderRadius: radiusVars['--cl-radius-full'],
      paddingInline: space['1'],
      alignItems: 'center',
      backgroundColor: colorVars['--cl-color-brand'],
      boxShadow: `0 0 0 2px ${colorVars['--cl-color-surface']}`,
      color: colorVars['--cl-color-brand-foreground'],
      content: { default: null, ':where([data-drag-count])': 'attr(data-drag-count)' },
      display: 'flex',
      fontSize: typeScaleVars['--cl-text-xs-size'],
      fontWeight: fontWeightVars['--cl-font-semibold'],
      insetBlockStart: '-0.5rem',
      insetInlineEnd: '-0.5rem',
      justifyContent: 'center',
      pointerEvents: 'none',
      position: 'absolute',
      height: space['5'],
      minWidth: space['5'],
    },
  },
  selectCell: {
    boxSizing: 'content-box',
    lineHeight: 0,
    paddingInlineEnd: 0,
    paddingInlineStart: space['4'],
    verticalAlign: 'middle',
    width: space['4'],
  },
  sticky: {
    backgroundColor: surface,
    backgroundImage: `linear-gradient(${tint}, ${tint})`,
    position: 'sticky',
    zIndex: { default: 1, ':focus-visible': 2 },
    '::before': {
      insetBlock: 0,
      content: '""',
      pointerEvents: 'none',
      position: 'absolute',
      width: scrollFadeVars['--cl-scroll-fade-size'],
    },
  },
  focusRing: {
    outlineOffset: { default: null, ':focus-visible': `calc(-1 * ${focusVars['--cl-focus-outline-width']})` },
    zIndex: { default: null, ':focus-visible': 2, ':where([data-drag-preview])': 3 },
  },
  empty: {
    insetInlineStart: 0,
    position: 'sticky',
    textAlign: 'center',
    maxWidth: '100cqi',
  },
  expandButton: {
    borderRadius: radiusVars['--cl-radius-sm'],
    alignItems: 'center',
    color: colorVars['--cl-color-foreground-secondary'],
    cursor: 'pointer',
    display: 'inline-flex',
    justifyContent: 'center',
    marginInlineEnd: space['0.5'],
    verticalAlign: 'middle',
    height: space['4'],
    width: space['4'],
  },
  expandIcon: {
    transform: {
      default: null,
      ':is([dir="rtl"] *):not([data-expanded] *)': 'scaleX(-1)',
      [stylex.when.ancestor('[data-expanded]', tableStateMarker)]: 'rotate(90deg)',
    },
    transitionDuration: durationVars['--cl-duration-fast'],
    transitionProperty: {
      default: 'transform',
      '@media (prefers-reduced-motion: reduce)': 'none',
    },
    transitionTimingFunction: easingVars['--cl-ease-default'],
  },
});

export const sortIcons = stylex.create({
  none: {
    display: {
      default: 'block',
      [stylex.when.ancestor('[data-sort-direction]', tableStateMarker)]: 'none',
    },
  },
  ascending: {
    display: {
      default: 'none',
      [stylex.when.ancestor('[data-sort-direction="ascending"]', tableStateMarker)]: 'block',
    },
  },
  descending: {
    display: {
      default: 'none',
      [stylex.when.ancestor('[data-sort-direction="descending"]', tableStateMarker)]: 'block',
    },
  },
});

export const layouts = stylex.create({
  auto: { tableLayout: 'auto' },
  fixed: { tableLayout: 'fixed' },
});

export const columnWidth = stylex.create({
  fixed: (width: string) => ({ width }),
});

export const tableMinWidth = stylex.create({
  fixed: (minWidth: string) => ({ minWidth }),
});

export const aligns = stylex.create({
  start: { textAlign: 'start' },
  center: { textAlign: 'center' },
  end: { textAlign: 'end' },
});

export const stickySides = stylex.create({
  start: {
    insetInlineStart: 0,
    '::before': {
      backgroundImage: { default: fadeRight, ':dir(rtl)': fadeLeft },
      insetInlineStart: '100%',
    },
  },
  end: {
    insetInlineEnd: 0,
    '::before': {
      backgroundImage: { default: fadeLeft, ':dir(rtl)': fadeRight },
      insetInlineEnd: '100%',
    },
  },
});
