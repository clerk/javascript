import * as stylex from '@stylexjs/stylex';

import { colorVars, fontFamilyVars, fontWeightVars, space, typeScaleVars } from '../tokens.stylex';

export const listItem = stylex.create({
  base: {
    gap: space['2'],
    paddingBlock: space['1.5'],
    alignItems: 'center',
    backgroundColor: {
      default: 'transparent',
      ':where([data-active])': colorVars['--cl-color-neutral-alpha-100'],
      '@media (hover: hover)': {
        default: null,
        ':hover:not(:disabled, [data-disabled], [aria-disabled="true"])': colorVars['--cl-color-neutral-alpha-100'],
      },
    },
    color: colorVars['--cl-color-foreground'],
    cursor: { default: 'pointer', ':where([data-disabled])': 'not-allowed' },
    display: 'flex',
    flexShrink: 0,
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    fontSize: typeScaleVars['--cl-text-sm-size'],
    fontWeight: fontWeightVars['--cl-font-normal'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    opacity: { default: 1, ':where([data-disabled])': 0.5 },
    paddingInlineEnd: space['1.5'],
    paddingInlineStart: space['1.5'],
    position: 'relative',
    textAlign: 'start',
    textDecorationLine: 'none',
    minHeight: space['8'],
    width: '100%',
    '::before': {
      insetBlock: `calc(-1 * ${space['0.5']})`,
      insetInline: `calc(-1 * ${space['0.5']})`,
      content: '""',
      pointerEvents: 'auto',
      position: 'absolute',
    },
  },
  media: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    aspectRatio: '1/1',
    display: 'flex',
    flexShrink: 0,
    justifyContent: 'center',
    width: space['5'],
  },
  label: {
    flexGrow: 1,
    minWidth: 0,
  },
  content: {
    display: 'flex',
    flexDirection: 'column',
    flexGrow: 1,
    minWidth: 0,
  },
  description: {
    color: colorVars['--cl-color-foreground-secondary'],
  },
  indicator: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    color: colorVars['--cl-color-foreground-secondary'],
    display: 'inline-flex',
    flexShrink: 0,
    marginInlineStart: 'auto',
    visibility: { default: 'hidden', ':where([data-selected])': 'visible' },
    height: space['5'],
  },
});
