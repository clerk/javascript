import * as stylex from '@stylexjs/stylex';

import {
  colorVars,
  durationVars,
  easingVars,
  fontFamilyVars,
  fontWeightVars,
  radiusVars,
  shadowVars,
  space,
  typeScaleVars,
} from '../../tokens.stylex';
import { segmentedControlScope } from './segmented-control.markers.stylex';

// Literals: StyleX cannot import them. Must match `tabs.styles.ts`.
const anchors = '@supports (anchor-scope: all) and (not (-moz-appearance: none))' as const;
const noAnchors = '@supports not ((anchor-scope: all) and (not (-moz-appearance: none)))' as const;
const forcedColors = '@media (forced-colors: active)' as const;
const activeAnchor = '--_cl-segmented-control-active';
const forcedTextVar = '--_cl-segmented-control-forced-text';
const secondaryText = `var(${forcedTextVar}, ${colorVars['--cl-color-foreground-secondary']})`;
const primaryText = `var(${forcedTextVar}, ${colorVars['--cl-color-foreground']})`;

const lead = durationVars['--cl-duration-base'];
const trail = durationVars['--cl-duration-slow'];

const scaleIn = stylex.keyframes({
  from: { transform: 'scale(0.94)' },
  to: { transform: 'scale(1)' },
});

const surface = {
  borderRadius: radiusVars['--cl-radius-md'],
  backgroundColor: { default: colorVars['--cl-color-surface'], [forcedColors]: 'Highlight' },
  boxShadow: shadowVars['--cl-shadow-sm'],
  forcedColorAdjust: 'none',
} as const;

export const styles = stylex.create({
  root: {
    // eslint-disable-next-line @stylexjs/valid-styles -- `anchor-scope`: anchor positioning postdates StyleX's property allowlist; it compiles and emits correctly.
    anchorScope: activeAnchor,
    padding: space['0.5'],
    borderRadius: `calc(${radiusVars['--cl-radius-md']} + ${space['0.5']})`,
    alignItems: 'center',
    backgroundColor: colorVars['--cl-color-surface-subtle'],
    display: 'inline-flex',
    isolation: 'isolate',
    position: 'relative',
    maxWidth: '100%',
    minWidth: 0,
    width: 'fit-content',
  },
  fullWidth: {
    display: 'flex',
    width: '100%',
  },
  indicator: {
    ...surface,
    // eslint-disable-next-line @stylexjs/valid-styles -- `position-anchor`: anchor positioning postdates StyleX's property allowlist; it compiles and emits correctly.
    positionAnchor: activeAnchor,
    display: {
      [anchors]: { default: 'none', ':has(~ [data-selected])': 'block' },
      default: 'none',
    },
    insetBlockEnd: 'anchor(end)',
    insetBlockStart: 'anchor(start)',
    insetInlineEnd: 'anchor(end)',
    insetInlineStart: 'anchor(start)',
    pointerEvents: 'none',
    position: 'absolute',
    transitionDuration: {
      default: `${trail}, ${lead}`,
      ':where([data-direction="backward"])': `${lead}, ${trail}`,
      '@media (prefers-reduced-motion: reduce)': {
        default: durationVars['--cl-duration-instant'],
        ':where([data-direction="backward"])': durationVars['--cl-duration-instant'],
      },
    },
    transitionProperty: 'inset-inline-start, inset-inline-end',
    transitionTimingFunction: easingVars['--cl-ease-enter'],
  },
  item: {
    // eslint-disable-next-line @stylexjs/valid-styles -- `anchor-name`: anchor positioning postdates StyleX's property allowlist; it compiles and emits correctly.
    anchorName: { default: null, ':where([data-selected])': activeAnchor },
    [forcedTextVar]: {
      default: null,
      [forcedColors]: {
        default: 'ButtonText',
        ':is([data-disabled])': 'GrayText',
        ':where([data-selected])': 'HighlightText',
      },
    },
    borderRadius: radiusVars['--cl-radius-md'],
    borderStyle: 'none',
    paddingInline: space['3'],
    alignItems: 'center',
    appearance: 'none',
    backgroundColor: 'transparent',
    color: {
      default: secondaryText,
      ':where([data-selected])': primaryText,
      '@media (hover: hover)': {
        default: null,
        ':hover:not([data-selected]):not([data-disabled])': primaryText,
      },
    },
    cursor: { default: 'pointer', ':is([data-disabled])': 'not-allowed' },
    display: 'inline-flex',
    flexBasis: { default: null, [stylex.when.ancestor('[data-full-width]', segmentedControlScope)]: 0 },
    flexGrow: { default: null, [stylex.when.ancestor('[data-full-width]', segmentedControlScope)]: 1 },
    flexShrink: 1,
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    fontSize: typeScaleVars['--cl-text-sm-size'],
    fontWeight: fontWeightVars['--cl-font-medium'],
    justifyContent: 'center',
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    opacity: { default: 1, ':is([data-disabled])': 0.5 },
    position: 'relative',
    userSelect: 'none',
    whiteSpace: 'nowrap',
    zIndex: { default: null, ':focus-visible': 1 },
    height: space['8'],
    minWidth: 0,
  },
  fallbackIndicator: {
    ...surface,
    inset: 0,
    animationDuration: durationVars['--cl-duration-base'],
    animationName: { default: scaleIn, '@media (prefers-reduced-motion: reduce)': 'none' },
    animationTimingFunction: easingVars['--cl-ease-enter'],
    display: {
      default: 'none',
      [noAnchors]: { default: 'none', ':where([data-selected] > *)': 'block' },
    },
    pointerEvents: 'none',
    position: 'absolute',
    zIndex: -1,
  },
});
