import * as stylex from '@stylexjs/stylex';

import { colorVars, fontWeightVars, space } from '../../tokens.stylex';

export const styles = stylex.create({
  root: {
    gap: space['2'],
    display: 'flex',
    flexDirection: 'column',
  },
  horizontal: {
    gap: space['2'],
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  header: {
    alignItems: 'baseline',
    columnGap: space['2'],
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  content: {
    '--_cl-feedback-gap': space['1'],
    gap: space['1'],
    display: 'flex',
    flexDirection: 'column',
    flexGrow: 1,
    minWidth: 0,
  },
  label: {
    // eslint-disable-next-line @stylexjs/valid-styles -- `text-box-edge` postdates StyleX's property allowlist; it compiles and emits correctly.
    textBoxEdge: 'cap alphabetic',
    // eslint-disable-next-line @stylexjs/valid-styles -- `text-box-trim` postdates StyleX's property allowlist; it compiles and emits correctly.
    textBoxTrim: 'trim-start',
    color: colorVars['--cl-color-foreground'],
    fontWeight: fontWeightVars['--cl-font-medium'],
  },
  message: {
    margin: 0,
  },
  description: {
    color: colorVars['--cl-color-foreground-secondary'],
  },
});

export const descriptionAlign = stylex.create({
  start: {
    textAlign: 'start',
  },
  center: {
    textAlign: 'center',
  },
});
