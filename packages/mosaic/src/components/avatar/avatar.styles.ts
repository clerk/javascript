import * as stylex from '@stylexjs/stylex';

import { colorVars, fontFamilyVars, fontWeightVars, radiusVars, space } from '../../tokens.stylex';

export const styles = stylex.create({
  // root — sizes and positions its parts; fill comes from the image or fallback
  base: {
    alignItems: 'center',
    aspectRatio: '1 / 1',
    display: 'inline-flex',
    flexShrink: 0,
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    fontWeight: fontWeightVars['--cl-font-medium'],
    justifyContent: 'center',
    lineHeight: 1,
    position: 'relative',
    userSelect: 'none',
    verticalAlign: 'middle',
  },

  interactive: {
    background: 'transparent',
    // An avatar used as a native button has no border shrinking the avatar inside it.
    borderWidth: 0,
    appearance: 'none',
    cursor: {
      default: 'pointer',
      ':is(:disabled, [aria-disabled="true"])': 'not-allowed',
    },
  },

  overlay: {
    outlineColor: colorVars['--cl-color-neutral-subtle'],
    outlineOffset: '-1px',
    outlineStyle: 'solid',
    outlineWidth: '1px',
  },

  // Carries the root's radius rather than leaning on the clip alone, so a part that paints its own
  // fill rounds off cleanly instead of showing a corner.
  image: {
    borderRadius: 'inherit',
    aspectRatio: '1 / 1',
    display: 'block',
    objectFit: 'cover',
    position: 'absolute',
    height: '100%',
    width: '100%',
  },

  // fallback fills the box, centering its content and inheriting the sized font
  fallback: {
    borderRadius: 'inherit',
    alignItems: 'center',
    backgroundColor: colorVars['--cl-color-neutral-alpha-200'],
    color: colorVars['--cl-color-foreground'],
    display: 'flex',
    justifyContent: 'center',
    height: '100%',
    width: '100%',
  },

  // `visibility` over `aria-hidden` or `inert`: it clears the page, the accessibility tree, and the
  // tab order at once, and still lets a click through to the row this sits in.
  fallbackContent: {
    visibility: 'hidden',
  },

  icon: {
    borderColor: colorVars['--cl-color-border-subtle'],
    borderRadius: radiusVars['--cl-radius-full'],
    borderStyle: 'solid',
    borderWidth: '1px',
    overflow: 'hidden',
    alignItems: 'center',
    backgroundColor: colorVars['--cl-color-surface'],
    boxSizing: 'border-box',
    display: 'flex',
    insetBlockEnd: `calc(${space['2']} * -1)`,
    insetInlineStart: `calc(${space['1']} * -1)`,
    justifyContent: 'center',
    position: 'absolute',
    height: space['6'],
    width: space['6'],
  },
});

// shape — square takes the radius its size sets (see `mediaSizes`); circle rounds fully
export const shapes = stylex.create({
  circle: { borderRadius: radiusVars['--cl-radius-full'] },
  square: { borderRadius: 'var(--_cl-media-radius)' },
});

// size — the box and radius come from `mediaSizes`; font-size is ~0.4x the box, the ceiling at which
// two initials still clear the circle's clip.
export const sizes = stylex.create({
  // eslint-disable-next-line mosaic/use-style-tokens -- Initials are sized to fit the avatar box, independently of the body text scale.
  xs: { fontSize: '0.625rem' },
  // eslint-disable-next-line mosaic/use-style-tokens -- Initials are sized to fit the avatar box, independently of the body text scale.
  sm: { fontSize: '0.8125rem' },
  // eslint-disable-next-line mosaic/use-style-tokens -- Initials are sized to fit the avatar box, independently of the body text scale.
  md: { fontSize: '0.9375rem' },
  // eslint-disable-next-line mosaic/use-style-tokens -- Initials are sized to fit the avatar box, independently of the body text scale.
  lg: { fontSize: '1.125rem' },
  fit: {
    '--_cl-media-radius': radiusVars['--cl-radius-md'],
    // eslint-disable-next-line mosaic/use-style-tokens -- Initials are sized to fit the avatar box, independently of the body text scale.
    fontSize: '0.75rem',
    height: '100%',
    width: '100%',
  },
});
