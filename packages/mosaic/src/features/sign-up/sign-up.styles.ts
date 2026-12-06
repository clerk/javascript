import * as stylex from '@stylexjs/stylex';

import { space } from '../../tokens.stylex';

export const styles = stylex.create({
  fieldStack: {
    gap: space['4'],
    display: 'grid',
  },
  nameRow: {
    gap: space['4'],
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
  spotlightGroup: {
    display: 'contents',
  },
  spotlightHidden: {
    display: 'none',
  },
  // Holds only the empty form that Continue submits, so it keeps no gap.
  contentEmpty: {
    paddingBlock: 0,
  },
});
