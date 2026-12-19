import * as stylex from '@stylexjs/stylex';

import { colorVars, fontWeightVars, radiusVars, space } from '../../tokens.stylex';

export const styles = stylex.create({
  logos: { gap: space['3'], alignItems: 'center' },
  logoContain: { objectFit: 'contain' },
  skeletonCentered: { marginInline: 'auto' },
  skeletonFill: { width: '100%' },
  organizationAccess: { gap: space['3'], display: 'flex', flexDirection: 'column' },
  organizationPicker: { marginBlockStart: `calc(${space['3']} * -1)` },
  organizationPickerTrigger: { inlineSize: '100%', marginBlockStart: space['3'] },
  organizationAccessLabel: { fontWeight: fontWeightVars['--cl-font-medium'] },
  scopes: {
    borderColor: colorVars['--cl-color-border'],
    borderRadius: radiusVars['--cl-radius-md'],
    borderStyle: 'solid',
    borderWidth: '1px',
    overflow: 'hidden',
  },
  scopesTitle: {
    paddingBlock: space['2'],
    paddingInline: space['3'],
    backgroundColor: colorVars['--cl-color-surface-subtle'],
    borderBlockEndColor: colorVars['--cl-color-border'],
    borderBlockEndStyle: 'solid',
    borderBlockEndWidth: '1px',
    fontWeight: fontWeightVars['--cl-font-medium'],
  },
  scopeList: { listStyleType: 'none', maxBlockSize: '20rem' },
  scopeRow: {
    paddingBlock: space['2'],
    paddingInline: space['3'],
    borderBlockStartColor: colorVars['--cl-color-border'],
    borderBlockStartStyle: 'solid',
    borderBlockStartWidth: { default: 0, ':not(:first-child)': '1px' },
  },
  scopeText: { gap: space['0.5'], display: 'flex', flexDirection: 'column' },
  scopeLabel: { gap: space['2'], alignItems: 'center', display: 'flex' },
  footer: { flexDirection: 'column' },
  accountSwitcher: {
    gap: space['1'],
    alignItems: 'center',
    display: 'flex',
    justifyContent: 'center',
    minWidth: 0,
  },
  accountSwitcherIdentifier: { minWidth: 0 },
  accountSwitcherAction: {
    gap: space['1'],
    alignItems: 'center',
    display: 'inline-flex',
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  inlineLink: { borderWidth: 0, fontSize: 'inherit', lineHeight: 'inherit', verticalAlign: 'baseline' },
  nowrap: { whiteSpace: 'nowrap' },
});
