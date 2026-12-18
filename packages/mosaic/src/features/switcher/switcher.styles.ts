import * as stylex from '@stylexjs/stylex';

import { radiusVars, space } from '../../tokens.stylex';

export const styles = stylex.create({
  rowAvatar: {
    '--_cl-avatar-radius': radiusVars['--cl-radius-sm'],
    // eslint-disable-next-line mosaic/use-style-tokens -- Initials must fit the compact 20px account avatar; the text scale has no equivalent size.
    fontSize: '0.5rem',
    height: space['5'],
    width: space['5'],
  },

  rowLabel: {
    gap: space['1.5'],
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },

  rowLabelText: {
    minWidth: 0,
  },

  rowBadge: {
    flexShrink: 0,
  },

  titleBadge: {
    '--_cl-media-radius': radiusVars['--cl-radius-sm'],
    // eslint-disable-next-line mosaic/use-style-tokens -- Initials must fit the compact title badge; the text scale has no equivalent size.
    fontSize: '0.4375rem',
  },

  // The organization list scrolls; the header and footer stay put. The scroll area carries the
  // overflow, the edge fades, the scrollbar and the scroll padding they need, so only the cap
  // is ours.
  scroll: {
    maxHeight: '18rem',
  },
});
