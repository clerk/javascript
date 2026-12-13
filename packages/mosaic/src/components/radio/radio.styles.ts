import * as stylex from '@stylexjs/stylex';

import { colorVars, durationVars, radiusVars, space } from '../../tokens.stylex';
import { radioInputMarker } from './radio.markers.stylex';

// eslint-disable-next-line mosaic/use-style-tokens -- Preserve the existing control hover border; no current color token has this value.
const hoverBorderColor = 'light-dark(#bebebe, #525252)';

export const styles = stylex.create({
  section: {
    margin: 0,
    padding: 0,
    borderStyle: 'none',
    minInlineSize: 0,
    width: '100%',
  },
  sectionLabel: {
    padding: 0,
    marginBottom: space['3'],
  },
  root: {
    display: 'inline-flex',
    flexShrink: 0,
    position: 'relative',
    verticalAlign: 'middle',
  },
  input: {
    borderColor: {
      default: colorVars['--cl-color-border'],
      ':checked': colorVars['--cl-color-brand'],
      '@media (hover: hover)': {
        ':hover:not(:disabled):not(:checked)': hoverBorderColor,
      },
    },
    borderRadius: radiusVars['--cl-radius-full'],
    borderStyle: 'solid',
    borderWidth: '1px',
    appearance: 'none',
    backgroundColor: {
      default: colorVars['--cl-color-surface'],
      ':checked': colorVars['--cl-color-brand'],
    },
    cursor: { default: 'pointer', ':disabled': 'not-allowed' },
    display: 'block',
    flexShrink: 0,
    opacity: { default: null, ':disabled': 0.5 },
    position: 'relative',
    transitionDuration: {
      default: durationVars['--cl-duration-base'],
      ':checked': durationVars['--cl-duration-instant'],
      '@media (hover: hover)': {
        default: null,
        ':hover:not(:disabled, [data-disabled], [aria-disabled="true"])': durationVars['--cl-duration-instant'],
      },
    },
    transitionProperty: 'background-color, border-color',
    transitionTimingFunction: 'linear',
  },
  hitTarget: {
    '::before': {
      inset: `calc(-1 * ${space['3']})`,
      content: '""',
      display: { default: 'none', '@media (pointer: coarse)': 'block' },
      position: 'absolute',
    },
  },
  fieldHitTarget: {
    '::before': {
      inset: `calc(-1 * (${space['2']} + 1px))`,
      display: 'block',
    },
  },
  indicator: {
    borderRadius: radiusVars['--cl-radius-full'],
    backgroundColor: colorVars['--cl-color-brand-foreground'],
    display: {
      default: 'none',
      [stylex.when.siblingBefore(':checked', radioInputMarker)]: 'block',
    },
    insetBlockStart: '50%',
    insetInlineStart: '50%',
    pointerEvents: 'none',
    position: 'absolute',
    transform: 'translate(-50%, -50%)',
  },
});

export const sizes = stylex.create({
  sm: { '--_cl-icon-size': space['3.5'], height: 'var(--_cl-icon-size)', width: 'var(--_cl-icon-size)' },
  md: { '--_cl-icon-size': space['4'], height: 'var(--_cl-icon-size)', width: 'var(--_cl-icon-size)' },
});

export const indicatorSizes = stylex.create({
  sm: { height: space['1.5'], width: space['1.5'] },
  md: { height: space['1.5'], width: space['1.5'] },
});

export const layouts = stylex.create({
  stack: {
    gap: {
      default: space['3'],
      ':has(> fieldset)': space['5'],
    },
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
  },
  grid: {
    gap: space['3'],
    display: 'grid',
    gridTemplateColumns: `repeat(auto-fill, minmax(min(14rem, 100%), 1fr))`,
    width: '100%',
  },
});
