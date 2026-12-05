import * as stylex from '@stylexjs/stylex';

import { colorVars, fontFamilyVars, fontWeightVars, radiusVars, space, typeScaleVars } from '../../tokens.stylex';

const iconSize = space['4'];

export const styles = stylex.create({
  root: {
    borderRadius: radiusVars['--cl-radius-lg'],
    borderStyle: 'solid',
    borderWidth: '1px',
    gap: `calc(${space['2']} + (1lh - ${iconSize}) / 2)`,
    paddingBlock: space['2'],
    alignItems: 'flex-start',
    color: colorVars['--cl-color-foreground'],
    display: 'flex',
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    fontSize: typeScaleVars['--cl-text-sm-size'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    paddingInlineEnd: `calc(${space['2']} + (1lh - 1cap) / 2)`,
    paddingInlineStart: `calc(${space['2']} + (1lh - ${iconSize}) / 2)`,
  },
  icon: {
    flexShrink: 0,
    height: '1lh',
    width: iconSize,
  },
  content: {
    gap: space['1'],
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  label: {
    fontWeight: fontWeightVars['--cl-font-medium'],
  },
  description: {
    color: colorVars['--cl-color-foreground-secondary'],
    textWrap: 'pretty',
  },
});

export const rootColors = stylex.create({
  neutral: {
    borderColor: colorVars['--cl-color-border'],
    backgroundColor: colorVars['--cl-color-neutral-subtle'],
  },
  warning: {
    borderColor: colorVars['--cl-color-warning-border'],
    backgroundColor: colorVars['--cl-color-warning-subtle'],
  },
  negative: {
    borderColor: colorVars['--cl-color-negative-border'],
    backgroundColor: colorVars['--cl-color-negative-subtle'],
  },
  positive: {
    borderColor: colorVars['--cl-color-positive-border'],
    backgroundColor: colorVars['--cl-color-positive-subtle'],
  },
});

export const iconColors = stylex.create({
  neutral: { color: colorVars['--cl-color-foreground-secondary'] },
  warning: { color: colorVars['--cl-color-warning'] },
  negative: { color: colorVars['--cl-color-negative'] },
  positive: { color: colorVars['--cl-color-positive'] },
});
