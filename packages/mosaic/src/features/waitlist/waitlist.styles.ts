import * as stylex from '@stylexjs/stylex';

import { space, typeScaleVars } from '../../tokens.stylex';

export const styles = stylex.create({
  redirecting: {
    gap: space['2'],
    alignItems: 'flex-start',
    display: 'flex',
    fontSize: typeScaleVars['--cl-text-sm-size'],
    justifyContent: 'center',
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
  },
});
