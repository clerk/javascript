import * as stylex from '@stylexjs/stylex';

import { colorVars, durationVars, easingVars, focusVars, fontWeightVars, space } from '../../tokens.stylex';

const DETAILS_GAP = space['4'];
const ringRoom = `calc(${focusVars['--cl-focus-outline-width']} + ${focusVars['--cl-focus-outline-offset']})`;

export const styles = stylex.create({
  root: {
    gap: space['2'],
    display: 'flex',
    flexDirection: 'column',
  },
  horizontal: {
    gap: space['2'],
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  header: {
    alignItems: 'baseline',
    columnGap: space['2'],
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  content: {
    '--_cl-feedback-gap': space['1'],
    gap: space['1'],
    display: 'flex',
    flexDirection: 'column',
    flexGrow: 1,
    minWidth: 0,
  },
  details: {
    marginBlockStart: `calc(${space['1']} * -1)`,
  },
  // The mask fades the clip line over the empty gap, so no hard edge crosses the text; the inline
  // padding keeps a focus ring inside the masked box.
  detailsClip: {
    marginInline: `calc(${ringRoom} * -1)`,
    paddingInline: ringRoom,
    maskImage: `linear-gradient(to bottom, transparent, black ${DETAILS_GAP})`,
  },
  detailsBody: {
    gap: space['3'],
    display: 'flex',
    flexDirection: 'column',
    opacity: {
      default: 1,
      ':where([data-starting-style], [data-ending-style])': 0,
    },
    paddingBlockStart: DETAILS_GAP,
    transitionDelay: {
      default: durationVars['--cl-duration-fast'],
      ':where([data-ending-style])': durationVars['--cl-duration-instant'],
      '@media (prefers-reduced-motion: reduce)': durationVars['--cl-duration-instant'],
    },
    transitionDuration: durationVars['--cl-duration-fast'],
    transitionProperty: 'opacity',
    transitionTimingFunction: {
      default: easingVars['--cl-ease-enter'],
      ':where([data-ending-style])': easingVars['--cl-ease-exit'],
    },
  },
  label: {
    color: colorVars['--cl-color-foreground'],
    fontWeight: fontWeightVars['--cl-font-medium'],
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Field.Root` compiles and emits correctly.
    textAlign: 'var(--_cl-field-align, start)',
    userSelect: 'none',
  },
  message: {
    margin: 0,
  },
  description: {
    color: colorVars['--cl-color-foreground-secondary'],
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Field.Root` compiles and emits correctly.
    textAlign: 'var(--_cl-field-align, start)',
  },
  feedback: {
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Field.Root` compiles and emits correctly.
    justifyContent: 'var(--_cl-field-justify, flex-start)',
    // eslint-disable-next-line @stylexjs/valid-styles -- The rule allows only keywords; a `--_cl-*` var from `Field.Root` compiles and emits correctly.
    textAlign: 'var(--_cl-field-align, start)',
  },
});

export const rootAlign = stylex.create({
  start: { '--_cl-field-align': 'start', '--_cl-field-justify': 'flex-start' },
  center: { '--_cl-field-align': 'center', '--_cl-field-justify': 'center' },
});
