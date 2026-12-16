import * as stylex from '@stylexjs/stylex';

import { colorVars, fontFamilyVars, fontWeightVars, radiusVars, space, typeScaleVars } from '../../tokens.stylex';

export const item = stylex.create({
  base: {
    // The icon in `Item.Media` rides the row's text strength rather than its own, the way
    // `Button` does it. `Icon` reads the var (`icon.styles.ts`) — StyleX can't emit a descendant
    // rule, so the value crosses the element boundary as a custom property. It is restated in
    // `interactive` rather than gaining a hover branch here: StyleX resolves a property to the
    // last style that declares it, so the two can't merge.
    '--_cl-icon-color': colorVars['--cl-color-foreground-secondary'],
    padding: space['3'],
    borderColor: colorVars['--cl-color-border-subtle'],
    borderRadius: radiusVars['--cl-radius-lg'],
    borderStyle: 'solid',
    borderWidth: '1px',
    gap: space['3'],
    alignItems: 'center',
    color: colorVars['--cl-color-foreground-secondary'],
    display: 'flex',
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    fontSize: typeScaleVars['--cl-text-sm-size'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    textAlign: 'start',
    width: '100%',
  },

  // interactive rows (rendered as a link, button or radio card via `render`) gain hover + cursor.
  // Only these promote on hover: a static row is not pointing at anything, so its icon and label
  // hold. A row that is standing down while another action runs keeps its look rather than
  // dimming, so it holds its opacity where `Button` drops to 0.5. The pointer still reaches it,
  // which is what shows `not-allowed`, so every hover branch has to exclude a standing-down row
  // itself. Both spellings count: a row that has to stay focusable while it waits carries
  // `aria-disabled` instead of the native attribute. A radio card reflects its own state as
  // `data-checked` and `data-disabled`; only a `data-disabled` row dims.
  interactive: {
    '--_cl-icon-color': {
      default: colorVars['--cl-color-foreground-secondary'],
      '@media (hover: hover)': {
        default: null,
        ':hover:not(:disabled, [aria-disabled="true"], [data-disabled])': colorVars['--cl-color-neutral'],
      },
    },
    borderColor: {
      default: colorVars['--cl-color-border-subtle'],
      ':where([data-checked])': colorVars['--cl-color-foreground'],
      '@media (hover: hover)': {
        default: null,
        ':hover:not(:disabled, [aria-disabled="true"], [data-disabled], [data-checked])':
          colorVars['--cl-color-border'],
      },
    },
    backgroundColor: {
      default: null,
      ':active:not(:disabled, [aria-disabled="true"], [data-disabled])': colorVars['--cl-color-neutral-alpha-200'],
      ':where([data-checked])': colorVars['--cl-color-neutral-alpha-100'],
      '@media (hover: hover)': {
        ':hover:not(:disabled, [aria-disabled="true"], [data-disabled], [data-checked]):not(:active)':
          colorVars['--cl-color-neutral-alpha-100'],
      },
    },
    color: {
      default: colorVars['--cl-color-foreground-secondary'],
      '@media (hover: hover)': {
        default: null,
        ':hover:not(:disabled, [aria-disabled="true"], [data-disabled])': colorVars['--cl-color-foreground'],
      },
    },
    cursor: {
      default: 'pointer',
      ':is(:disabled, [aria-disabled="true"], [data-disabled])': 'not-allowed',
    },
    opacity: {
      default: null,
      ':where([data-disabled])': 0.5,
    },
    position: 'relative',
  },
});

export const media = stylex.create({
  base: {
    alignItems: 'center',
    aspectRatio: '1/1',
    display: 'flex',
    flexShrink: 0,
    justifyContent: 'center',
    width: space['10'],
  },
});

export const content = stylex.create({
  base: {
    display: 'flex',
    flexDirection: 'column',
    flexGrow: 1,
    justifyContent: 'center',
    minWidth: 0,
  },
});

export const label = stylex.create({
  base: {
    fontSize: typeScaleVars['--cl-text-sm-size'],
    fontWeight: fontWeightVars['--cl-font-medium'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
  },

  default: {
    color: colorVars['--cl-color-foreground'],
  },
  // Declares no color, so `reset`'s `inherit` stands and the row's own color reaches it. That is
  // what carries it through the hover promotion on an interactive row, which a fixed color would
  // freeze. It has to stay undeclared here rather than restated: StyleX resolves a property to the
  // last style that declares it, so `base` cannot hold a color either.
  interactive: {},
});

export const description = stylex.create({
  base: {
    color: colorVars['--cl-color-foreground-secondary'],
    fontSize: typeScaleVars['--cl-text-xs-size'],
    fontWeight: fontWeightVars['--cl-font-normal'],
    lineHeight: typeScaleVars['--cl-text-xs-leading'],
  },
});

export const actions = stylex.create({
  base: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    flexShrink: 0,
  },
});

export const group = stylex.create({
  base: {
    gap: space['2'],
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
  },
});
