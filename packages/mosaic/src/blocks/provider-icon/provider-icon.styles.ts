import * as stylex from '@stylexjs/stylex';

import { colorVars, radiusVars, space } from '../../tokens.stylex';

export const styles = stylex.create({
  icon: { display: 'block', objectFit: 'contain', height: space['4'], width: space['4'] },
  masked: {
    backgroundColor: 'currentColor',
    display: 'block',
    maskPosition: 'center',
    maskRepeat: 'no-repeat',
    maskSize: 'contain',
    height: space['4'],
    width: space['4'],
  },
  mask: (url: string) => ({ maskImage: `url(${JSON.stringify(url)})` }),
  appleOffset: {
    transform: 'translateY(-1px)',
  },
  fallback: {
    borderRadius: radiusVars['--cl-radius-sm'],
    alignItems: 'center',
    backgroundColor: `color-mix(in oklab, ${colorVars['--cl-color-neutral']} 8%, transparent)`,
    color: colorVars['--cl-color-neutral'],
    display: 'inline-flex',
    // eslint-disable-next-line mosaic/use-style-tokens -- The fallback glyph must fit its 16px icon box; the text scale has no equivalent size.
    fontSize: '0.625rem',
    justifyContent: 'center',
    height: space['4'],
    width: space['4'],
  },
});
