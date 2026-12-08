import * as stylex from '@stylexjs/stylex';

import { space } from '../../tokens.stylex';

export const styles = stylex.create({
  link: {
    display: 'block',
  },
  image: {
    display: 'block',
    maxBlockSize: space['10'],
    maxInlineSize: space['40'],
  },
  sized: (width: number, height: number) => ({
    aspectRatio: `${width} / ${height}`,
    blockSize: 'auto',
    inlineSize: `min(${width}px, ${space['40']}, ${space['10']} * ${width} / ${height})`,
  }),
});
