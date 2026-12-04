import * as stylex from '@stylexjs/stylex';

import {
  colorVars,
  fontFamilyVars,
  fontWeightVars,
  radiusVars,
  shadowVars,
  space,
  typeScaleVars,
} from '../../tokens.stylex';

const chipRadius = radiusVars['--cl-radius-md'];
const chipBorder = '1px';

export const styles = stylex.create({
  bar: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
  },
  list: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
  },
  chip: {
    borderColor: colorVars['--cl-color-border'],
    borderRadius: chipRadius,
    borderStyle: {
      default: 'solid',
      ':where([data-draft])': 'dashed',
    },
    borderWidth: chipBorder,
    overflow: 'hidden',
    alignItems: 'stretch',
    backgroundColor: colorVars['--cl-color-surface'],
    color: colorVars['--cl-color-foreground'],
    display: 'inline-flex',
    fontFamily: fontFamilyVars['--cl-font-family-sans'],
    fontSize: typeScaleVars['--cl-text-sm-size'],
    lineHeight: typeScaleVars['--cl-text-sm-leading'],
    height: space['8'],
    maxWidth: '100%',
  },
  segment: {
    font: 'inherit',
    borderColor: colorVars['--cl-color-border-subtle'],
    borderStyle: 'none',
    gap: space['1'],
    outline: 'none',
    paddingInline: space['2'],
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderInlineStartStyle: {
      default: 'solid',
      ':first-child': 'none',
    },
    borderInlineStartWidth: chipBorder,
    color: 'inherit',
    display: 'inline-flex',
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  field: {
    fontWeight: fontWeightVars['--cl-font-medium'],
  },
  operator: {
    color: colorVars['--cl-color-foreground-secondary'],
  },
  value: {
    overflow: 'hidden',
    flexShrink: 1,
    textOverflow: 'ellipsis',
    minWidth: 0,
  },
  placeholder: {
    color: colorVars['--cl-color-foreground-secondary'],
  },
  interactive: {
    backgroundColor: {
      default: 'transparent',
      ':focus-visible': colorVars['--cl-color-neutral-alpha-200'],
      ':where([data-open])': colorVars['--cl-color-neutral-alpha-100'],
      '@media (hover: hover)': {
        default: null,
        ':hover:not(:disabled)': colorVars['--cl-color-neutral-alpha-100'],
      },
    },
    cursor: { default: 'pointer', ':disabled': 'not-allowed' },
  },
  remove: {
    paddingInline: 0,
    justifyContent: 'center',
    width: space['8'],
  },
  panel: {
    padding: space['3'],
    borderColor: colorVars['--cl-color-border-subtle'],
    borderRadius: radiusVars['--cl-radius-xl'],
    borderStyle: 'solid',
    borderWidth: '1px',
    gap: space['3'],
    backgroundColor: colorVars['--cl-color-surface'],
    boxShadow: shadowVars['--cl-shadow-md'],
    color: colorVars['--cl-color-foreground'],
    display: 'flex',
    flexDirection: 'column',
  },
  panelRow: {
    gap: space['2'],
    alignItems: 'center',
    display: 'flex',
  },
  panelInput: {
    flexGrow: 1,
    minWidth: 0,
  },
  panelActions: {
    gap: space['2'],
    display: 'flex',
    justifyContent: 'flex-end',
  },
});
