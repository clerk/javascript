import * as stylex from '@stylexjs/stylex';

import { space } from '../../tokens.stylex';

export const styles = stylex.create({
  root: {
    gap: space['6'],
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
  },
  rootInHost: {
    flex: '1',
    gap: 0,
    minHeight: 0,
  },
  title: {
    display: 'block',
  },
  backTitle: {
    alignItems: 'flex-start',
    display: 'flex',
    flexDirection: 'column',
  },
  back: {
    marginBlockEnd: space['2'],
    marginInlineStart: `calc(-1 * ${space['2']})`,
  },
  body: {
    gap: space['6'],
    display: 'flex',
    flexDirection: 'column',
  },
  footer: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    justifyContent: 'flex-end',
  },
  sections: {
    gap: space['8'],
    display: 'flex',
    flexDirection: 'column',
  },
  steps: {
    width: '100%',
  },
  stepsInHost: {
    flex: '1',
    display: 'flex',
    flexDirection: 'column',
    height: 'auto',
    minHeight: 0,
  },
  step: {
    transform: 'none',
    transitionProperty: 'opacity',
  },
  stepInHost: {
    flex: '1',
    insetBlockEnd: { default: null, ':where([data-closed])': 0 },
    minHeight: 0,
  },
});
