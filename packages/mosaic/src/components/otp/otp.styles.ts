import * as stylex from '@stylexjs/stylex';

import {
  colorVars,
  durationVars,
  easingVars,
  fontFamilyVars,
  fontWeightVars,
  radiusVars,
  space,
  typeScaleVars,
} from '../../tokens.stylex';

// eslint-disable-next-line mosaic/use-style-tokens -- Preserve the existing field focus treatment; no current color or shadow token has this value.
const focusBorderColor = 'light-dark(#bebebe, #525252)';
// eslint-disable-next-line mosaic/use-style-tokens -- Preserve the existing field focus treatment; no current color or shadow token has this value.
const focusShadow = '0 0 0 3px light-dark(rgb(23 23 23 / 8%), rgb(255 255 255 / 8%))';
const invalidFocusShadow = `0 0 0 3px ${colorVars['--cl-color-negative-alpha-300']}`;
const positiveFocusShadow = `0 0 0 3px ${colorVars['--cl-color-positive-alpha-300']}`;

const anchors = '@supports (anchor-scope: all) and (not (-moz-appearance: none))' as const;
const noAnchors = '@supports not ((anchor-scope: all) and (not (-moz-appearance: none)))' as const;
const activeAnchor = '--_cl-otp-active';
const ringGlide = `var(--cl-otp-ring-duration, ${durationVars['--cl-duration-base']})`;

const shake = stylex.keyframes({
  '0%, 100%': { translate: '0 0' },
  '20%': { translate: '-4px 0' },
  '40%': { translate: '4px 0' },
  '60%': { translate: '-3px 0' },
  '80%': { translate: '2px 0' },
});

const blink = stylex.keyframes({
  '0%, 100%': { opacity: 1 },
  '50%': { opacity: 0 },
});

export const styles = stylex.create({
  root: {
    // eslint-disable-next-line @stylexjs/valid-styles -- `anchor-scope`: anchor positioning postdates StyleX's property allowlist; it compiles and emits correctly.
    anchorScope: activeAnchor,
    gap: space['2'],
    alignItems: 'center',
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Field.Root` or `Card.Root` compiles and emits correctly.
    alignSelf: 'var(--_cl-field-justify, var(--_cl-card-justify, flex-start))',
    display: 'flex',
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Field.Root` or `Card.Root` compiles and emits correctly.
    justifySelf: 'var(--_cl-field-justify, var(--_cl-card-justify, flex-start))',
    position: 'relative',
    maxWidth: '100%',
    minWidth: 0,
    width: 'fit-content',
  },
  input: {
    // eslint-disable-next-line mosaic/use-style-tokens -- Keep the autofill background transition effectively paused; this is not an interaction duration.
    transitionDuration: { default: null, ':autofill': '600000s' },
    transitionProperty: { default: null, ':autofill': 'background-color' },
    '::selection': { backgroundColor: 'transparent' },
  },
  rejected: {
    animationDuration: durationVars['--cl-duration-slower'],
    animationName: {
      default: null,
      ':where([data-rejected])': shake,
      '@media (prefers-reduced-motion: reduce)': 'none',
    },
    animationTimingFunction: easingVars['--cl-ease-default'],
  },
  ringed: {
    borderColor: {
      default: colorVars['--cl-color-border'],
      [noAnchors]: {
        default: null,
        ':focus-visible': focusBorderColor,
        ':focus-visible:where([aria-invalid="true"])': colorVars['--cl-color-negative'],
        ':where([data-active])': focusBorderColor,
        ':where([data-active][aria-invalid="true"])': colorVars['--cl-color-negative'],
      },
      ':where([aria-invalid="true"])': colorVars['--cl-color-negative'],
      '@media (hover: hover)': {
        ':hover:not(:disabled, [data-disabled], [aria-disabled="true"], :read-only):not([aria-invalid="true"])':
          focusBorderColor,
      },
    },
    boxShadow: {
      default: null,
      [noAnchors]: {
        default: null,
        ':focus-visible': focusShadow,
        ':focus-visible:where([aria-invalid="true"])': invalidFocusShadow,
        ':where([data-active])': focusShadow,
        ':where([data-active][aria-invalid="true"])': invalidFocusShadow,
      },
    },
  },
  forcedActive: {
    outline: {
      default: null,
      '@media (forced-colors: active)': { default: null, ':where([data-active])': '2px solid CanvasText' },
    },
    outlineOffset: {
      default: null,
      '@media (forced-colors: active)': { default: null, ':where([data-active])': '2px' },
    },
  },
  caret: {
    '::after': {
      animationDuration: '1s',
      animationIterationCount: 'infinite',
      animationName: { default: blink, '@media (prefers-reduced-motion: reduce)': 'none' },
      animationTimingFunction: 'step-end',
      borderInlineStartColor: colorVars['--cl-color-brand'],
      borderInlineStartStyle: 'solid',
      borderInlineStartWidth: '1px',
      content: '""',
      height: '1em',
    },
  },
  anchor: {
    // eslint-disable-next-line @stylexjs/valid-styles -- `anchor-name`: anchor positioning postdates StyleX's property allowlist; it compiles and emits correctly.
    anchorName: { default: null, ':where([data-active])': activeAnchor },
  },
  ring: {
    // eslint-disable-next-line @stylexjs/valid-styles -- `position-anchor`: anchor positioning postdates StyleX's property allowlist; it compiles and emits correctly.
    positionAnchor: activeAnchor,
    borderRadius: radiusVars['--cl-radius-lg'],
    boxShadow: {
      default: `inset 0 0 0 1px ${focusBorderColor}, ${focusShadow}`,
      ':where([data-status="error"])': `inset 0 0 0 1px ${colorVars['--cl-color-negative']}, 0 0 0 3px ${colorVars['--cl-color-negative-alpha-300']}`,
    },
    display: { [anchors]: 'block', default: 'none' },
    insetBlockEnd: 'anchor(end)',
    insetBlockStart: 'anchor(start)',
    insetInlineEnd: 'anchor(end)',
    insetInlineStart: 'anchor(start)',
    opacity: { default: 0, ':where([data-visible])': 1 },
    pointerEvents: 'none',
    position: 'absolute',
    transitionDuration: {
      default: '0s',
      ':where([data-visible])': `${durationVars['--cl-duration-fast']}, 0s, 0s, 0s, 0s`,
      ':where([data-visible][data-glide])': `${durationVars['--cl-duration-fast']}, ${ringGlide}, ${ringGlide}, ${ringGlide}, ${ringGlide}`,
    },
    transitionProperty: {
      default: 'opacity, inset-inline-start, inset-inline-end, inset-block-start, inset-block-end',
      '@media (prefers-reduced-motion: reduce)': 'opacity',
    },
    transitionTimingFunction: easingVars['--cl-ease-enter'],
  },
  selected: {
    borderColor: {
      default: focusBorderColor,
      ':where([aria-invalid="true"])': colorVars['--cl-color-negative'],
    },
    boxShadow: {
      default: focusShadow,
      ':where([aria-invalid="true"])': invalidFocusShadow,
    },
  },
  separator: {
    color: colorVars['--cl-color-foreground-secondary'],
    flexShrink: 0,
    fontSize: typeScaleVars['--cl-text-lg-size'],
    lineHeight: typeScaleVars['--cl-text-lg-leading'],
  },
  slot: {
    borderRadius: radiusVars['--cl-radius-lg'],
    alignItems: 'center',
    aspectRatio: '1',
    backgroundColor: colorVars['--cl-color-input'],
    color: colorVars['--cl-color-foreground'],
    display: 'flex',
    flexShrink: 1,
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    fontVariantNumeric: 'tabular-nums',
    fontWeight: fontWeightVars['--cl-font-medium'],
    justifyContent: 'center',
    lineHeight: 1,
    textAlign: 'center',
    minHeight: 0,
    minWidth: 0,
  },
  // The success cell restates the focus shadow so a verified code keeps its colour
  // while focused, mirroring how the shared surface handles `aria-invalid`.
  success: {
    borderColor: {
      default: colorVars['--cl-color-positive'],
      ':focus-visible': colorVars['--cl-color-positive'],
      '@media (hover: hover)': {
        ':hover:not(:disabled, [data-disabled], [aria-disabled="true"])': colorVars['--cl-color-positive'],
      },
    },
    boxShadow: {
      default: null,
      ':focus-visible': positiveFocusShadow,
    },
    transitionDuration: durationVars['--cl-duration-base'],
  },
});

export const sizes = stylex.create({
  sm: {
    fontSize: typeScaleVars['--cl-text-base-size'],
    width: space['8'],
  },
  md: {
    fontSize: typeScaleVars['--cl-text-lg-size'],
    width: space['12'],
  },
});
