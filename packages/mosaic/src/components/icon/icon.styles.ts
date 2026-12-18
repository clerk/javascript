import * as stylex from '@stylexjs/stylex';

import { durationVars, space } from '../../tokens.stylex';

export const styles = stylex.create({
  base: {
    // A container that wants the icon at a different strength than its label writes
    // `--_cl-icon-color` (see `item.styles.ts`); everywhere else the icon inherits as before.
    color: 'var(--_cl-icon-color, currentColor)',
    display: 'inline-block',
    flexShrink: 0,
    // Transitions don't inherit, so the container's own color transition doesn't animate this.
    // The default is `instant` because the arrival never varies (see `motion.md`); only the exit
    // is contextual, so a container that wants one hands its timing down the same way it hands
    // down `--_cl-icon-color` (see `button.styles.ts`).
    transitionDuration: `var(--_cl-icon-duration, ${durationVars['--cl-duration-instant']})`,
    transitionProperty: 'color',
    transitionTimingFunction: 'linear',
  },
});

export const sizes = stylex.create({
  sm: { '--_cl-icon-size': space['3.5'], height: 'var(--_cl-icon-size)', width: 'var(--_cl-icon-size)' },
  md: { '--_cl-icon-size': space['4'], height: 'var(--_cl-icon-size)', width: 'var(--_cl-icon-size)' },
  lg: { '--_cl-icon-size': space['5'], height: 'var(--_cl-icon-size)', width: 'var(--_cl-icon-size)' },
  // Sized by the font around it, for an icon that sits in running text or a heading.
  inherit: { '--_cl-icon-size': '1em', height: 'var(--_cl-icon-size)', width: 'var(--_cl-icon-size)' },
});
