import * as stylex from '@stylexjs/stylex';

import { colorVars, fontWeightVars, radiusVars, space, typeScaleVars } from '../../../tokens.stylex';

export const styles = stylex.create({
  stepStack: {
    gap: space['4'],
    display: 'flex',
    flexDirection: 'column',
  },
  stepHeading: {
    gap: space['1'],
    display: 'flex',
    flexDirection: 'column',
  },
  footerActions: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    marginInlineStart: 'auto',
  },
  row: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
  },
  rowBetween: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    justifyContent: 'space-between',
    width: '100%',
  },
  tokenRow: {
    gap: space['2'],
    alignItems: 'end',
    display: 'flex',
  },
  grow: {
    flexGrow: 1,
    minWidth: 0,
  },
  savedContent: {
    alignContent: 'center',
  },
  runSelect: {
    alignSelf: 'flex-start',
  },
  runOption: {
    gap: space['2'],
    alignItems: 'center',
    display: 'inline-flex',
    minWidth: 0,
  },
  instructionsList: {
    gap: space['1'],
    display: 'flex',
    flexDirection: 'column',
    listStyleType: 'decimal',
    paddingInlineStart: space['5'],
  },
  instructionsBullets: {
    listStyleType: 'disc',
  },
  rolesHeader: {
    gap: space['3'],
    alignItems: 'flex-start',
    display: 'flex',
    justifyContent: 'space-between',
    width: '100%',
  },
  rolesToggle: {
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  priorityCell: {
    gap: space['1.5'],
    alignItems: 'center',
    display: 'inline-flex',
  },
  dragHandle: {
    color: colorVars['--cl-color-foreground-secondary'],
    cursor: {
      default: null,
      ':active:not([data-disabled])': 'grabbing',
      ':not([data-disabled])': 'grab',
    },
  },
  draggingRow: {
    opacity: 0.4,
  },
  dropTargetRow: {
    outline: {
      default: null,
      '@media (forced-colors: active)': '2px solid Highlight',
    },
    backgroundColor: colorVars['--cl-color-brand-alpha-100'],
  },
  dropTargetBeforeCell: {
    boxShadow: `inset 0 2px 0 0 ${colorVars['--cl-color-brand']}`,
  },
  dropTargetAfterCell: {
    boxShadow: `inset 0 -2px 0 0 ${colorVars['--cl-color-brand']}`,
  },
  subtleRow: {
    backgroundColor: colorVars['--cl-color-surface-subtle'],
  },
  loadingBox: {
    paddingBlock: space['8'],
    alignItems: 'center',
    display: 'flex',
    justifyContent: 'center',
  },
  tipRow: {
    gap: space['2'],
    alignItems: 'flex-start',
    display: 'flex',
  },
  policyLabel: {
    gap: space['1'],
    alignItems: 'center',
    display: 'inline-flex',
  },
  policyConnections: {
    gap: space['2'],
    display: 'flex',
    flexWrap: 'wrap',
  },
  connectionName: {
    gap: space['2'],
    alignItems: 'center',
    display: 'inline-flex',
  },
  domainBody: {
    overflow: 'hidden',
    paddingInline: 0,
    backgroundColor: colorVars['--cl-color-surface-subtle'],
  },
  domainEntry: {
    borderBlockStartColor: colorVars['--cl-color-border-subtle'],
    borderBlockStartStyle: 'solid',
    borderBlockStartWidth: {
      default: '1px',
      ':first-child': '0px',
    },
  },
  domainRowSurface: {
    paddingInline: space['4'],
    backgroundColor: colorVars['--cl-color-surface'],
    minHeight: space['14'],
  },
  domainRowWithNotice: {
    borderBlockEndColor: colorVars['--cl-color-border-subtle'],
    borderBlockEndStyle: 'solid',
    borderBlockEndWidth: '1px',
    borderEndEndRadius: `calc(${radiusVars['--cl-radius-xl']} - 1px)`,
    borderEndStartRadius: `calc(${radiusVars['--cl-radius-xl']} - 1px)`,
  },
  domainRow: {
    gap: space['3'],
    alignItems: 'center',
    display: 'flex',
    justifyContent: 'space-between',
    width: '100%',
  },
  domainStatuses: {
    gap: space['3'],
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
    marginInlineStart: 'auto',
  },
  statusChip: {
    gap: space['1'],
    alignItems: 'center',
    display: 'inline-flex',
    whiteSpace: 'nowrap',
  },
  verificationFooter: {
    gap: space['3'],
    paddingBlock: space['2.5'],
    paddingInline: space['4'],
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    width: '100%',
  },
  domainNoticeContent: {
    gap: space['2'],
    alignItems: 'flex-start',
    color: colorVars['--cl-color-foreground-secondary'],
    display: 'flex',
    fontSize: typeScaleVars['--cl-text-sm-size'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    minWidth: 0,
  },
  connectionSlotRow: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    width: '100%',
  },
  connectionSlotSelect: {
    flexGrow: 1,
    maxWidth: '20rem',
    minWidth: 0,
  },
  nestedFieldLabel: {
    fontWeight: fontWeightVars['--cl-font-medium'],
  },
  dnsRow: {
    gap: space['3'],
    alignItems: 'center',
    display: 'flex',
  },
  dnsLabel: {
    flexShrink: 0,
    minWidth: '5.5rem',
  },
  disabledTooltipTrigger: {
    cursor: 'not-allowed',
    width: 'fit-content',
  },
  disabledText: {
    color: colorVars['--cl-color-foreground-disabled'],
    cursor: 'not-allowed',
  },
});
