import * as stylex from '@stylexjs/stylex';

import { colorVars, fontWeightVars, radiusVars, space, typeScaleVars } from '../../../tokens.stylex';

export const styles = stylex.create({
  stack: {
    gap: space['6'],
    display: 'flex',
    flexDirection: 'column',
  },
  tableStack: {
    gap: space['4'],
    display: 'flex',
    flexDirection: 'column',
  },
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
  compactTitle: {
    fontSize: typeScaleVars['--cl-text-sm-size'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
  },
  compactDescription: {
    fontSize: typeScaleVars['--cl-text-xs-size'],
    lineHeight: typeScaleVars['--cl-text-xs-leading'],
    textWrap: 'pretty',
  },
  headerActions: {
    gap: space['3'],
    flexGrow: 0,
    justifyContent: 'end',
    marginInlineStart: 'auto',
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
  runSelect: {
    width: '100%',
  },
  runOption: {
    gap: space['2'],
    alignItems: 'center',
    display: 'inline-flex',
    minWidth: 0,
  },
  instructionsList: {
    gap: space['1'],
    color: colorVars['--cl-color-foreground-secondary'],
    display: 'flex',
    flexDirection: 'column',
    fontSize: typeScaleVars['--cl-text-sm-size'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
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
    fontVariantNumeric: 'tabular-nums',
  },
  dragHandle: {
    color: colorVars['--cl-color-foreground-secondary'],
    cursor: 'grab',
  },
  draggingRow: {
    opacity: 0.4,
  },
  dropTargetRow: {
    boxShadow: `inset 0 2px 0 0 ${colorVars['--cl-color-brand']}`,
  },
  everyoneRow: {
    backgroundColor: colorVars['--cl-color-surface-subtle'],
  },
  directoryRow: {
    backgroundColor: colorVars['--cl-color-surface-subtle'],
  },
  directoryRowIcon: {
    color: colorVars['--cl-color-foreground-secondary'],
    flexShrink: 0,
  },
  roleArrow: {
    color: colorVars['--cl-color-foreground-secondary'],
    display: 'inline-flex',
  },
  roleSelectCell: {
    width: '100%',
  },
  manageStack: {
    gap: space['5'],
    display: 'flex',
    flexDirection: 'column',
  },
  providerCard: {
    gap: space['3'],
    alignItems: 'center',
    display: 'flex',
    justifyContent: 'space-between',
    width: '100%',
  },
  loadingBox: {
    paddingBlock: space['8'],
    alignItems: 'center',
    display: 'flex',
    justifyContent: 'center',
  },
  tipRow: {
    gap: space['2'],
    alignItems: 'center',
    color: colorVars['--cl-color-foreground-secondary'],
    display: 'flex',
  },
  errorInline: {
    gap: space['1.5'],
    alignItems: 'center',
    display: 'flex',
  },
  policyLabel: {
    gap: space['1'],
    alignItems: 'center',
    display: 'inline-flex',
  },
  policyStatusBadge: {
    marginInlineStart: space['2'],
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
  providerIcon: {
    flexShrink: 0,
    objectFit: 'contain',
    height: space['4'],
    width: space['4'],
  },
  policySection: {
    gap: space['2'],
    display: 'flex',
    flexDirection: 'column',
  },
  policySectionHeader: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    justifyContent: 'space-between',
    width: '100%',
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
    borderEndEndRadius: radiusVars['--cl-radius-xl'],
    borderEndStartRadius: radiusVars['--cl-radius-xl'],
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
  domainNoticeIcon: {
    flexShrink: 0,
  },
  radioCardBody: {
    gap: space['4'],
    paddingBlock: space['4'],
    paddingInline: space['4'],
    display: 'flex',
    flexDirection: 'column',
  },
  radioNested: {
    gap: space['2.5'],
    display: 'flex',
    flexDirection: 'column',
    paddingInlineStart: space['6'],
    marginTop: space['2.5'],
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
  fullWidth: {
    width: '100%',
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
  policyStatusRow: {
    gap: space['2.5'],
    alignItems: 'center',
    display: 'flex',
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
