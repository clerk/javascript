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

const focusBorderColor = 'light-dark(#bebebe, #525252)';
const focusShadow = '0 0 0 3px light-dark(rgb(23 23 23 / 8%), rgb(255 255 255 / 8%))';
const positiveFocusShadow = `0 0 0 3px ${colorVars['--cl-color-positive-alpha-300']}`;

const shake = stylex.keyframes({
  '0%, 100%': { translate: '0 0' },
  '20%': { translate: '-4px 0' },
  '40%': { translate: '4px 0' },
  '60%': { translate: '-3px 0' },
  '80%': { translate: '2px 0' },
});

export const styles = stylex.create({
  root: {
    gap: space['2'],
    alignItems: 'center',
    direction: 'ltr',
    display: 'flex',
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Field.Root` or `Card.Root` compiles and emits correctly.
    justifyContent: 'var(--_cl-field-justify, var(--_cl-card-justify, flex-start))',
    position: 'relative',
    width: '100%',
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
      default: null,
      ':focus-visible': colorVars['--cl-color-border'],
      ':focus-visible:where([aria-invalid="true"])': colorVars['--cl-color-negative'],
      ':where([aria-invalid="true"])': colorVars['--cl-color-negative'],
    },
    boxShadow: {
      default: null,
      ':focus-visible': 'none',
      ':focus-visible:where([aria-invalid="true"])': 'none',
    },
  },
  ring: {
    borderRadius: radiusVars['--cl-radius-lg'],
    boxShadow: {
      default: `inset 0 0 0 1px ${focusBorderColor}, ${focusShadow}`,
      ':where([data-status="error"])': `inset 0 0 0 1px ${colorVars['--cl-color-negative']}, 0 0 0 3px ${colorVars['--cl-color-negative-alpha-300']}`,
    },
    insetBlockStart: 0,
    insetInlineStart: 0,
    opacity: { default: 0, ':where([data-visible])': 1 },
    pointerEvents: 'none',
    position: 'absolute',
    transform: 'translateX(var(--_cl-otp-ring-x, 0px))',
    transitionDuration: {
      default: `${durationVars['--cl-duration-fast']}, ${durationVars['--cl-duration-base']}`,
      ':where([data-rapid])': `${durationVars['--cl-duration-fast']}, var(--_cl-otp-ring-duration, ${durationVars['--cl-duration-fast']})`,
      ':where([data-snap])': `${durationVars['--cl-duration-fast']}, ${durationVars['--cl-duration-instant']}`,
    },
    transitionProperty: {
      default: 'opacity, transform',
      '@media (prefers-reduced-motion: reduce)': 'opacity',
    },
    transitionTimingFunction: {
      default: easingVars['--cl-ease-enter'],
      ':where([data-rapid])': 'linear',
    },
    height: 'var(--_cl-otp-ring-height, 0px)',
    width: 'var(--_cl-otp-ring-width, 0px)',
  },
  separator: {
    color: colorVars['--cl-color-foreground-secondary'],
    flexShrink: 0,
    fontSize: typeScaleVars['--cl-text-lg-size'],
    lineHeight: typeScaleVars['--cl-text-lg-leading'],
  },
  slot: {
    borderRadius: radiusVars['--cl-radius-lg'],
    aspectRatio: '1',
    caretColor: colorVars['--cl-color-brand'],
    color: colorVars['--cl-color-foreground'],
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    fontVariantNumeric: 'tabular-nums',
    fontWeight: fontWeightVars['--cl-font-medium'],
    lineHeight: 1,
    textAlign: 'center',
    minHeight: 0,
    width: '100%',
    '::selection': { backgroundColor: 'transparent' },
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
    maxWidth: space['8'],
  },
  md: {
    fontSize: typeScaleVars['--cl-text-lg-size'],
    maxWidth: space['12'],
  },
});
