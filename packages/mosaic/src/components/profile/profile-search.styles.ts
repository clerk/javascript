import * as stylex from '@stylexjs/stylex';

import { colorVars, fontWeightVars, space, typeScaleVars } from '../../tokens.stylex';

const highlight = colorVars['--cl-color-neutral-alpha-100'];
const gap = space['3'];

const fade = stylex.keyframes({
  from: { backgroundColor: highlight, boxShadow: `0 0 0 ${gap} ${highlight}` },
  to: { backgroundColor: 'transparent', boxShadow: `0 0 0 ${gap} transparent` },
});

export const styles = stylex.create({
  search: {
    flexShrink: 0,
    marginBlockEnd: space['3'],
    width: '100%',
  },

  results: {
    padding: 0,
    gap: space['3'],
    flexGrow: 1,
    maxHeight: 'none',
    minHeight: 0,
  },

  group: {
    gap: space['0.5'],
    display: 'flex',
    flexDirection: 'column',
  },

  groupLabel: {
    gap: space['1.5'],
    paddingBlock: space['1'],
    paddingInline: space['2'],
    alignItems: 'center',
    color: colorVars['--cl-color-foreground-secondary'],
    display: 'flex',
    fontSize: typeScaleVars['--cl-text-xs-size'],
    fontWeight: fontWeightVars['--cl-font-medium'],
    lineHeight: typeScaleVars['--cl-text-xs-leading'],
  },

  groupIcon: {
    alignItems: 'center',
    display: 'inline-flex',
    flexShrink: 0,
  },

  match: {
    backgroundColor: 'transparent',
    color: 'inherit',
    fontWeight: fontWeightVars['--cl-font-semibold'],
  },

  target: {
    outline: 'none',
    scrollMarginBlockEnd: space['12'],
    scrollMarginBlockStart: space['12'],
  },

  targetHighlighted: {
    animationDuration: '1.5s',
    animationName: fade,
    animationTimingFunction: 'linear',
  },
});
