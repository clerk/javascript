import * as stylex from '@stylexjs/stylex';

import { space } from '../../tokens.stylex';

export const styles = stylex.create({
  link: {
    display: 'block',
  },
  image: {
    blockSize: space['10'],
    display: 'block',
    inlineSize: 'auto',
    maxInlineSize: space['40'],
    objectFit: 'contain',
  },
  sized: (ratio: number) => ({
    aspectRatio: ratio,
    blockSize: 'auto',
    inlineSize: `min(${space['40']}, clamp(${space['6']} * ${ratio}, ${space['10']}, ${space['10']} * ${ratio}))`,
  }),
});
