import * as stylex from '@stylexjs/stylex';

const mark = 'var(--_cl-chart-mark)';

export const lineStyles = stylex.create({
  lines: {
    zIndex: 1,
  },
  line: {
    stroke: mark,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    strokeWidth: 1.5,
  },
  dashed: {
    strokeDasharray: '2 4',
  },
  dot: {
    fill: mark,
    stroke: 'none',
  },
  color: (color: string) => ({ '--_cl-chart-mark': color }),
});
