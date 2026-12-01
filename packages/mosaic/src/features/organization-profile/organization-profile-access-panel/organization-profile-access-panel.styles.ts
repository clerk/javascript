import * as stylex from '@stylexjs/stylex';

import { colorVars, radiusVars, space } from '../../../tokens.stylex';

export const styles = stylex.create({
  stack: {
    gap: space['4'],
    display: 'flex',
    flexDirection: 'column',
  },
  tightStack: {
    gap: space['1'],
    display: 'flex',
    flexDirection: 'column',
  },
  footerActions: {
    columnGap: space['2'],
    display: 'flex',
    justifyContent: 'flex-end',
    marginInlineStart: 'auto',
  },
  footerStepper: {
    marginInlineEnd: 'auto',
  },
  list: {
    margin: 0,
    gap: space['1'],
    color: colorVars['--cl-color-foreground-secondary'],
    display: 'flex',
    flexDirection: 'column',
    paddingInlineStart: space['5'],
  },
  bullets: {
    listStyleType: 'disc',
  },
  numbers: {
    listStyleType: 'decimal',
  },
  tip: {
    gap: space['1.5'],
    alignItems: 'center',
    color: colorVars['--cl-color-foreground-secondary'],
    display: 'flex',
  },
  logo: {
    display: 'block',
    objectFit: 'contain',
    height: space['4'],
    width: space['4'],
  },
  logoFallback: {
    borderRadius: radiusVars['--cl-radius-sm'],
    alignItems: 'center',
    backgroundColor: `color-mix(in oklab, ${colorVars['--cl-color-neutral']} 8%, transparent)`,
    color: colorVars['--cl-color-neutral'],
    display: 'inline-flex',
    fontSize: '0.625rem',
    justifyContent: 'center',
    height: space['4'],
    width: space['4'],
  },
  inline: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
  },
  spread: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    justifyContent: 'space-between',
  },
  result: {
    padding: space['4'],
    borderColor: colorVars['--cl-color-border'],
    borderRadius: radiusVars['--cl-radius-lg'],
    borderStyle: 'solid',
    borderWidth: 1,
    gap: space['4'],
    display: 'flex',
    flexDirection: 'column',
  },
  resultSelect: {
    minWidth: 0,
    width: '100%',
  },
  missing: {
    color: colorVars['--cl-color-negative'],
  },
  saved: {
    gap: space['2'],
    paddingBlock: space['8'],
    alignItems: 'center',
    display: 'flex',
    flexDirection: 'column',
    textAlign: 'center',
  },
  fill: {
    flexGrow: 1,
    minWidth: 0,
  },
  domainList: {
    gap: space['2'],
    display: 'flex',
    flexWrap: 'wrap',
  },
  connectionRow: {
    gap: space['2'],
    alignItems: 'flex-end',
    display: 'flex',
  },
  nested: {
    gap: space['3'],
    display: 'flex',
    flexDirection: 'column',
    paddingInlineStart: space['6'],
  },
  ownership: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    justifyContent: 'space-between',
  },
  select: {
    maxWidth: '100%',
    width: '16rem',
  },
  footer: {
    gap: space['2'],
    paddingBlock: space['4'],
    alignItems: 'center',
    borderBlockStartColor: colorVars['--cl-color-border'],
    borderBlockStartStyle: 'solid',
    borderBlockStartWidth: 1,
    display: 'flex',
    justifyContent: 'flex-end',
    marginBlockStart: space['6'],
  },
  statuses: {
    gap: space['3'],
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
  },
  record: {
    gap: space['3'],
    alignItems: 'center',
    display: 'grid',
    gridTemplateColumns: 'auto 1fr',
    justifyItems: 'start',
  },
});
