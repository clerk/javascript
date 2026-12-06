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
    color: colorVars['--cl-color-foreground'],
    fontWeight: fontWeightVars['--cl-font-medium'],
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Field.Root` compiles and emits correctly.
    textAlign: 'var(--_cl-field-align, start)',
    userSelect: 'none',
  },
  message: {
    margin: 0,
  },
  description: {
    color: colorVars['--cl-color-foreground-secondary'],
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Field.Root` compiles and emits correctly.
    textAlign: 'var(--_cl-field-align, start)',
  },
  feedback: {
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Field.Root` compiles and emits correctly.
    justifyContent: 'var(--_cl-field-justify, flex-start)',
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Field.Root` compiles and emits correctly.
    textAlign: 'var(--_cl-field-align, start)',
  },
});

export const rootAlign = stylex.create({
  start: { '--_cl-field-align': 'start', '--_cl-field-justify': 'flex-start' },
  center: { '--_cl-field-align': 'center', '--_cl-field-justify': 'center' },
});
