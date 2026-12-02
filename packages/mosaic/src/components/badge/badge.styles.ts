import * as stylex from '@stylexjs/stylex';

import { colorVars, fontFamilyVars, fontWeightVars, radiusVars, space, typeScaleVars } from '../../tokens.stylex';
import { iconScope } from '../icon/icon.markers.stylex';

const height = space['5'];
const iconInset = `calc((${height} - 1em) / 2)`;
const radius = radiusVars['--cl-radius-full'];
const textInset = `calc((${height} - 1cap) / 2 + min(${radius}, ${height} / 2) * (1 - pi / 4))`;

// Every color but primary fills with its `-subtle` token and uses the saturated token as text;
// primary fills with the solid token and uses its `-foreground` for text. Every `-subtle` is a
// wash, so the chip stays visible on the page, the surface and the faded surface alike.
/* eslint-disable @stylexjs/no-lookahead-selectors -- every browser this package builds for
   supports `:has()` (`stylex-lightningcss.config.mjs`); an older one keeps the untightened padding. */
export const styles = stylex.create({
  base: {
    borderRadius: radius,
    gap: iconInset,
    alignItems: 'center',
    display: 'inline-flex',
    flexShrink: 0,
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    fontSize: typeScaleVars['--cl-text-xs-size'],
    fontWeight: fontWeightVars['--cl-font-medium'],
    justifyContent: 'center',
    lineHeight: typeScaleVars['--cl-text-xs-leading'],
    paddingInlineEnd: {
      default: textInset,
      [stylex.when.descendant(':last-child:not(:first-child)', iconScope)]: iconInset,
    },
    paddingInlineStart: {
      default: textInset,
      [stylex.when.descendant(':first-child:not(:last-child)', iconScope)]: iconInset,
    },
    whiteSpace: 'nowrap',
    height,
    maxWidth: '100%',
    minWidth: 0,
  },
});
/* eslint-enable @stylexjs/no-lookahead-selectors */

export const colors = stylex.create({
  primary: {
    backgroundColor: colorVars['--cl-color-brand'],
    color: colorVars['--cl-color-brand-foreground'],
  },
  neutral: {
    backgroundColor: colorVars['--cl-color-neutral-subtle'],
    color: colorVars['--cl-color-foreground'],
  },
  warning: {
    backgroundColor: colorVars['--cl-color-warning-subtle'],
    color: colorVars['--cl-color-warning'],
  },
  negative: {
    backgroundColor: colorVars['--cl-color-negative-subtle'],
    color: colorVars['--cl-color-negative'],
  },
  positive: {
    backgroundColor: colorVars['--cl-color-positive-subtle'],
    color: colorVars['--cl-color-positive'],
  },
});
