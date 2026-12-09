import * as stylex from '@stylexjs/stylex';

import { space } from '../../../tokens.stylex';

export const styles = stylex.create({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: space['4'],
  },
  permissionList: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: space['1'],
  },
});
