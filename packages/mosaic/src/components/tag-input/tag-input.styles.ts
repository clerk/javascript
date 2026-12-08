import * as stylex from '@stylexjs/stylex';

import { colorVars, fontFamilyVars, radiusVars, space, typeScaleVars } from '../../tokens.stylex';

const padding = `calc((${space['8']} - 2px - ${space['6']}) / 2)`;

export const styles = stylex.create({
  root: {
    padding,
    borderRadius: radiusVars['--cl-radius-md'],
    gap: space['1'],
    alignContent: 'flex-start',
    alignItems: 'center',
    cursor: 'text',
    display: 'flex',
    flexWrap: 'wrap',
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    position: 'relative',
    minHeight: space['20'],
    width: '100%',
  },
  disabled: {
    borderColor: colorVars['--cl-color-border'],
    backgroundColor: `color-mix(in oklab, ${colorVars['--cl-color-neutral']} 5%, transparent)`,
    cursor: 'not-allowed',
  },
  list: {
    display: 'contents',
  },
  tagInvalid: {
    backgroundColor: colorVars['--cl-color-negative-subtle'],
    color: colorVars['--cl-color-negative'],
  },
  input: {
    borderStyle: 'none',
    borderWidth: 0,
    outline: 'none',
    paddingBlock: 0,
    paddingInline: space['1'],
    backgroundColor: 'transparent',
    color: colorVars['--cl-color-foreground'],
    cursor: { default: null, ':disabled': 'not-allowed', ':read-only': 'not-allowed' },
    flexBasis: '8ch',
    flexGrow: 1,
    fontFamily: 'inherit',
    fontSize: {
      default: typeScaleVars['--cl-text-sm-size'],
      '@media (pointer: coarse)': `max(1rem, ${typeScaleVars['--cl-text-sm-size']})`,
    },
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    height: space['6'],
    minWidth: 0,
    '::placeholder': {
      color: colorVars['--cl-color-input-placeholder'],
    },
  },
});
