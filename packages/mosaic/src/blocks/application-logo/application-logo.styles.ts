import * as stylex from '@stylexjs/stylex';

import { space } from '../../tokens.stylex';

export const styles = stylex.create({
  link: {
    display: 'block',
  },
  image: {
    blockSize: space['12'],
    display: 'block',
    inlineSize: 'auto',
    maxInlineSize: space['40'],
    objectFit: 'contain',
  },
});
