import * as stylex from '@stylexjs/stylex';

import { space, targetVars } from '../../tokens.stylex';

export const styles = stylex.create({
  base: {
    fieldSizing: 'content',
    paddingBlock: `calc(${space['2']} - 1px)`,
    resize: 'vertical',
    height: 'auto',
    minHeight: {
      default: `calc(var(--_cl-textarea-rows) * 1lh + ${space['4']})`,
      '@media (pointer: coarse)': `max(${targetVars['--cl-target-coarse']}, calc(var(--_cl-textarea-rows) * 1lh + ${space['4']}))`,
    },
  },
  disabled: {
    pointerEvents: 'auto',
    resize: 'none',
  },
  rows: (rows: number) => ({
    '--_cl-textarea-rows': rows,
  }),
});
