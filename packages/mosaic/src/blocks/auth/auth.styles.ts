import * as stylex from '@stylexjs/stylex';

import { space } from '../../tokens.stylex';

export const styles = stylex.create({
  captcha: {
    justifySelf: 'center',
  },
  fieldStack: {
    gap: space['4'],
    display: 'grid',
  },
  identity: {
    gap: space['1'],
    alignItems: 'center',
    display: 'flex',
    justifyContent: 'center',
    minWidth: 0,
  },
  identityText: {
    minWidth: 0,
  },
  loading: {
    justifyItems: 'center',
    paddingBlockEnd: space['10'],
    paddingBlockStart: space['10'],
  },
  protectCheck: {
    justifyItems: 'center',
  },
  // The challenge container stays mounted for the script, so an idle check keeps the part but not its gap.
  protectCheckIdle: {
    paddingBlock: 0,
  },
  protectCheckContainer: {
    display: 'block',
  },
  protectCheckContainerEmpty: {
    position: 'absolute',
  },
  status: {
    alignItems: 'center',
    display: 'flex',
    flexDirection: 'column',
  },
  walletsLoading: {
    display: 'grid',
    justifyItems: 'center',
  },
});
