import * as stylex from '@stylexjs/stylex';

import { colorVars, fontFamilyVars, fontWeightVars, radiusVars, space, typeScaleVars } from '../tokens.stylex';

export const styles = stylex.create({
  base: {
    color: colorVars['--cl-color-foreground'],
    display: 'block',
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    minWidth: 0,
    width: '100%',
    '::placeholder': {
      color: colorVars['--cl-color-input-placeholder'],
    },
  },
  singleLine: {
    '::-webkit-search-cancel-button': {
      appearance: 'none',
      display: 'none',
    },
    '::file-selector-button': {
      borderStyle: 'none',
      borderWidth: 0,
      backgroundColor: 'transparent',
      color: 'inherit',
      display: 'inline-flex',
      fontSize: typeScaleVars['--cl-text-sm-size'],
      fontWeight: fontWeightVars['--cl-font-medium'],
      lineHeight: typeScaleVars['--cl-text-sm-leading'],
      height: space['6'],
    },
  },
  ghost: {
    borderRadius: 0,
    borderStyle: 'none',
    borderWidth: 0,
    outline: 'none',
    backgroundColor: 'transparent',
    boxShadow: 'none',
    flexGrow: 1,
  },
});

export const sizes = stylex.create({
  sm: {
    borderRadius: radiusVars['--cl-radius-md'],
    paddingInline: `calc(${space['3']} - 1px)`,
    fontSize: {
      default: typeScaleVars['--cl-text-xs-size'],
      '@media (pointer: coarse)': `max(1rem, ${typeScaleVars['--cl-text-xs-size']})`,
    },
    lineHeight: typeScaleVars['--cl-text-xs-leading'],
    height: space['7'],
  },
  md: {
    borderRadius: radiusVars['--cl-radius-md'],
    paddingInline: `calc(${space['3']} - 1px)`,
    fontSize: {
      default: typeScaleVars['--cl-text-sm-size'],
      '@media (pointer: coarse)': `max(1rem, ${typeScaleVars['--cl-text-sm-size']})`,
    },
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    height: space['8'],
  },
  lg: {
    borderRadius: radiusVars['--cl-radius-lg'],
    paddingInline: `calc(${space['3']} - 1px)`,
    fontSize: {
      default: typeScaleVars['--cl-text-sm-size'],
      '@media (pointer: coarse)': `max(1rem, ${typeScaleVars['--cl-text-sm-size']})`,
    },
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    height: space['9'],
  },
});
