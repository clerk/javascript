import * as stylex from '@stylexjs/stylex';

import { fontFamilyVars } from '../../../tokens.stylex';

export const styles = stylex.create({
  qrCode: {
    display: 'flex',
    justifyContent: 'center',
  },
  mono: {
    fontFamily: fontFamilyVars['--cl-font-family-mono'],
  },
});
