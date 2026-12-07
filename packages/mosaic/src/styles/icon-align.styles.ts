import * as stylex from '@stylexjs/stylex';

export const iconAlign = stylex.create({
  text: {
    marginBlockEnd: 'calc(1lh - var(--_cl-icon-size))',
    transform: 'translateY(calc((1lh - var(--_cl-icon-size)) / 2))',
  },
});
