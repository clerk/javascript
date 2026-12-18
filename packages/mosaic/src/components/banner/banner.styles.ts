import * as stylex from '@stylexjs/stylex';

import { colorVars, fontFamilyVars, fontWeightVars, radiusVars, space, typeScaleVars } from '../../tokens.stylex';
import { bannerActionsScope } from './banner.markers.stylex';

const iconSize = space['4'];
const actionHeight = space['6'];

export const styles = stylex.create({
  root: {
    '--_cl-banner-action-offset': {
      default: '0px',
      // eslint-disable-next-line @stylexjs/no-lookahead-selectors -- every browser this package builds for supports `:has()`.
      [stylex.when.descendant(':where(*)', bannerActionsScope)]: `calc((${actionHeight} - 1lh) / 2)`,
    },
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
    overflowWrap: 'anywhere',
    paddingInlineEnd: `calc(${space['2']} + (1lh - 1cap) / 2)`,
    paddingInlineStart: `calc(${space['2']} + (1lh - ${iconSize}) / 2)`,
  },
  body: {
    alignItems: 'center',
    columnGap: space['3'],
    display: 'flex',
    flexGrow: 1,
    flexWrap: 'wrap',
    rowGap: `calc(${space['3']} - var(--_cl-banner-action-offset))`,
    minWidth: 0,
  },
  content: {
    gap: space['1'],
    paddingBlock: 'var(--_cl-banner-action-offset)',
    display: 'flex',
    flexBasis: '16rem',
    flexDirection: 'column',
    flexGrow: 1,
    minWidth: 0,
  },
  actions: {
    gap: space['1'],
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
    minWidth: 0,
  },
  icon: {
    marginBlockStart: 'var(--_cl-banner-action-offset)',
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
