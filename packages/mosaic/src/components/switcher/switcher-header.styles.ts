import * as stylex from '@stylexjs/stylex';

import { colorVars, fontWeightVars, space, typeScaleVars } from '../../tokens.stylex';

export const styles = stylex.create({
  root: {
    padding: space['3'],
    gap: space['3'],
    alignItems: 'center',
    display: 'flex',
  },

  content: {
    display: 'flex',
    flexBasis: 0,
    flexDirection: 'column',
    flexGrow: 1,
    minWidth: 0,
  },

  title: {
    color: colorVars['--cl-color-foreground'],
    fontSize: typeScaleVars['--cl-text-sm-size'],
    fontWeight: fontWeightVars['--cl-font-medium'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
  },

  titleRow: {
    gap: space['1.5'],
    alignItems: 'center',
    display: 'flex',
  },

  titleBadged: {
    minWidth: 0,
  },

  titleBadge: {
    display: 'flex',
    flexShrink: 0,
    height: space['4'],
    width: space['4'],
  },

  description: {
    color: colorVars['--cl-color-foreground-secondary'],
    fontSize: typeScaleVars['--cl-text-sm-size'],
    fontWeight: fontWeightVars['--cl-font-normal'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
  },
});
