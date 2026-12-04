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
    display: 'flex',
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Card.Root` compiles and emits correctly.
    justifyContent: 'var(--_cl-card-justify, flex-start)',
    width: '100%',
  },
  rejected: {
    animationDuration: durationVars['--cl-duration-slower'],
    animationName: {
      default: shake,
      '@media (prefers-reduced-motion: reduce)': 'none',
    },
    animationTimingFunction: easingVars['--cl-ease-default'],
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
