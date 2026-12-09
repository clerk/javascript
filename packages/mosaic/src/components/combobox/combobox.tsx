'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { Checkmark } from '../../icons/glyphs/checkmark';
import { ChevronDown } from '../../icons/glyphs/chevron-down';
import { Minus } from '../../icons/glyphs/minus';
import { X } from '../../icons/glyphs/x';
import type {
  ComboboxProps,
  ComboboxSelectAllProps as PrimitiveComboboxSelectAllProps,
  ComboboxSeparatorProps as PrimitiveComboboxSeparatorProps,
} from '../../primitives/combobox';
import { Combobox as HeadlessCombobox } from '../../primitives/combobox';
import { useRender } from '../../primitives/utils';
import type { MosaicComponentProps, MosaicStyleProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { listItem } from '../../styles/list-item.styles';
import { reset } from '../../styles/reset.styles';
import { truncationStyles } from '../../styles/typography.styles';
import { Button } from '../button';
import { Chip, type ChipLabelProps, type ChipMediaProps } from '../chip';
import { mergeIds, useOptionalFieldContext } from '../field/field.context';
import { Icon } from '../icon';
import { Input, InputContext, type InputVariant } from '../input';
import { InputGroup, type InputGroupRootProps } from '../input-group';
import { useOptionalInputGroupContext } from '../input-group/input-group.context';
import { scrollAreaRoot, scrollAreaViewport } from '../scroll-area';
import { selectAllScope } from './combobox.markers.stylex';
import { selectAllIndicator, separator, styles, trigger } from './combobox.styles';

export type ComboboxRootProps<Item = unknown> = ComboboxProps<Item>;
export type ComboboxSize = 'sm' | 'md' | 'lg';
export type ComboboxTriggerProps = MosaicComponentProps<'button'>;
export type ComboboxClearProps = MosaicComponentProps<'button'>;
export const ComboboxCollection = HeadlessCombobox.Collection;
export const ComboboxValue = HeadlessCombobox.Value;

export function ComboboxRoot<Item>({
  sideOffset = 8,
  openOnInputClick = true,
  disabled,
  ...props
}: ComboboxRootProps<Item>) {
  const field = useOptionalFieldContext();
  return (
    <HeadlessCombobox.Root
      sideOffset={sideOffset}
      openOnInputClick={openOnInputClick}
      disabled={disabled ?? field?.disabled}
      {...props}
    />
  );
}

export type ComboboxInputGroupProps = InputGroupRootProps;

export const ComboboxInputGroup = React.forwardRef<HTMLDivElement, ComboboxInputGroupProps>(
  function MosaicComboboxInputGroup(props, ref) {
    return (
      <HeadlessCombobox.InputGroup
        ref={ref}
        render={groupProps => (
          <InputGroup.Root
            {...groupProps}
            {...props}
          />
        )}
      />
    );
  },
);

export type ComboboxChipsProps = InputGroupRootProps;

const ChipsContext = React.createContext(false);

/** The input group for `multiple`: holds a `Chip` per selected value, then the input, and wraps as chips are added. */
export const ComboboxChips = React.forwardRef<HTMLDivElement, ComboboxChipsProps>(function MosaicComboboxChips(
  { xstyle, disabled, invalid, size, ...props },
  ref,
) {
  const field = useOptionalFieldContext();
  return (
    <ChipsContext.Provider value>
      <HeadlessCombobox.InputGroup
        ref={ref}
        render={groupProps => (
          <HeadlessCombobox.Chips
            {...groupProps}
            {...themeProps('combobox-chips')}
            {...props}
            aria-labelledby={
              props['aria-labelledby'] ?? (props['aria-label'] ? undefined : mergeIds(...(field?.labelIds ?? [])))
            }
            render={chipsProps => (
              <InputGroup.Root
                {...chipsProps}
                disabled={disabled}
                invalid={invalid}
                size={size}
                xstyle={[styles.chips, xstyle]}
              />
            )}
          />
        )}
      />
    </ChipsContext.Provider>
  );
});

export interface ComboboxChipProps extends MosaicComponentProps<'div'> {
  value: string;
  /** The remove button's action word, read before the chip's label: `Remove Clerk`. Defaults to `Remove`. */
  removeLabel?: string;
}

const ChipLabelIdContext = React.createContext<string | undefined>(undefined);

export const ComboboxChip = React.forwardRef<HTMLDivElement, ComboboxChipProps>(function MosaicComboboxChip(
  { value, removeLabel = 'Remove', xstyle, children, ...rest },
  ref,
) {
  const labelId = React.useId();
  const removeId = React.useId();

  return (
    <HeadlessCombobox.Chip
      ref={ref}
      value={value}
      {...themeProps('combobox-chip')}
      {...rest}
      render={props => (
        <Chip.Root
          {...props}
          xstyle={xstyle}
        />
      )}
    >
      <ChipLabelIdContext.Provider value={labelId}>
        {typeof children === 'string' || typeof children === 'number' || children == null ? (
          <ComboboxChipLabel>{children ?? value}</ComboboxChipLabel>
        ) : (
          children
        )}
      </ChipLabelIdContext.Provider>
      <HeadlessCombobox.ChipRemove
        id={removeId}
        aria-label={removeLabel}
        aria-labelledby={`${removeId} ${labelId}`}
        {...themeProps('combobox-chip-remove')}
        render={props => <Chip.Remove {...props} />}
      />
    </HeadlessCombobox.Chip>
  );
});

export type ComboboxChipMediaProps = ChipMediaProps;

export const ComboboxChipMedia = React.forwardRef<HTMLSpanElement, ComboboxChipMediaProps>(
  function MosaicComboboxChipMedia(props, ref) {
    return (
      <Chip.Media
        ref={ref}
        {...themeProps('combobox-chip-media')}
        {...props}
      />
    );
  },
);

export type ComboboxChipLabelProps = ChipLabelProps;

export const ComboboxChipLabel = React.forwardRef<HTMLSpanElement, ComboboxChipLabelProps>(
  function MosaicComboboxChipLabel(props, ref) {
    const labelId = React.useContext(ChipLabelIdContext);

    return (
      <Chip.Label
        ref={ref}
        id={labelId}
        {...themeProps('combobox-chip-label')}
        {...props}
      />
    );
  },
);

export const ComboboxTrigger = React.forwardRef<HTMLButtonElement, ComboboxTriggerProps>(function MosaicComboboxTrigger(
  { xstyle, render, children, ...rest },
  ref,
) {
  return (
    <HeadlessCombobox.Trigger
      ref={ref}
      render={
        render ??
        (props => (
          <Button
            xstyle={trigger.base}
            {...props}
          />
        ))
      }
      {...mergeStyleProps(themeProps('combobox-trigger'), stylex.props(xstyle), rest)}
    >
      {children ?? <Icon glyph={ChevronDown} />}
    </HeadlessCombobox.Trigger>
  );
});

export const ComboboxClear = React.forwardRef<HTMLButtonElement, ComboboxClearProps>(function MosaicComboboxClear(
  { xstyle, render, children, ...rest },
  ref,
) {
  return (
    <HeadlessCombobox.Clear
      ref={ref}
      render={
        render ??
        (props => (
          <Button
            xstyle={[trigger.base, trigger.clear]}
            {...props}
          />
        ))
      }
      {...mergeStyleProps(themeProps('combobox-clear'), stylex.props(xstyle), rest)}
    >
      {children ?? <Icon glyph={X} />}
    </HeadlessCombobox.Clear>
  );
});

export interface ComboboxInputProps extends Omit<MosaicComponentProps<'input'>, 'size'> {
  size?: ComboboxSize;
  variant?: InputVariant;
}

export const ComboboxInput = React.forwardRef<HTMLInputElement, ComboboxInputProps>(function MosaicComboboxInput(
  { size: sizeProp, variant: variantProp, render, xstyle, ...rest },
  ref,
) {
  const inputGroup = useOptionalInputGroupContext();
  const inputDefaults = React.useContext(InputContext);
  const variant = variantProp ?? inputDefaults?.variant ?? (inputGroup ? 'ghost' : 'default');
  const size = sizeProp ?? inputGroup?.size ?? inputDefaults?.size ?? 'md';
  const inChips = React.useContext(ChipsContext);

  return (
    <HeadlessCombobox.Input
      ref={ref}
      render={
        render ?? (
          <Input
            size={size}
            variant={variant}
            xstyle={inChips && styles.chipsInput}
          />
        )
      }
      {...mergeStyleProps(themeProps('combobox-input', { size, variant }), stylex.props(xstyle), rest)}
    />
  );
});

export interface ComboboxPopupProps extends MosaicComponentProps<'div'> {
  /** Overrides positioning against the input group or standalone input. */
  anchor?: React.ComponentPropsWithoutRef<typeof HeadlessCombobox.Positioner>['anchor'];
  /** Container the combobox portals into. Defaults to `document.body`. */
  portalRoot?: React.ComponentPropsWithoutRef<typeof HeadlessCombobox.Portal>['root'];
}

/** Floating listbox surface. Portal and positioning are handled internally. */
export const ComboboxPopup = React.forwardRef<HTMLDivElement, ComboboxPopupProps>(function MosaicComboboxPopup(
  { anchor, portalRoot, xstyle, children, ...rest },
  ref,
) {
  return (
    <HeadlessCombobox.Portal root={portalRoot}>
      <HeadlessCombobox.Positioner
        anchor={anchor}
        {...mergeStyleProps(themeProps('combobox-positioner'), stylex.props(reset.base, styles.positioner))}
      >
        <HeadlessCombobox.Popup
          ref={ref}
          {...mergeStyleProps(
            themeProps('combobox-popup'),
            stylex.props(reset.base, scrollAreaRoot, styles.popup, xstyle),
            rest,
          )}
        >
          <div
            {...mergeStyleProps(
              themeProps('combobox-viewport'),
              stylex.props(reset.base, ...scrollAreaViewport(), styles.viewport),
            )}
          >
            {children}
          </div>
        </HeadlessCombobox.Popup>
      </HeadlessCombobox.Positioner>
    </HeadlessCombobox.Portal>
  );
});

export type ComboboxListProps = MosaicComponentProps<'div'>;

/** Scrollable listbox used when the combobox is embedded in another surface. */
export const ComboboxList = React.forwardRef<HTMLDivElement, ComboboxListProps>(function MosaicComboboxList(
  { xstyle, ...rest },
  ref,
) {
  return (
    <HeadlessCombobox.List
      ref={ref}
      {...mergeStyleProps(
        themeProps('combobox-list'),
        stylex.props(reset.base, scrollAreaRoot, ...scrollAreaViewport(), styles.list, xstyle),
        rest,
      )}
    />
  );
});

export interface ComboboxItemProps extends MosaicComponentProps<'div'> {
  value: string;
  label?: string;
  disabled?: boolean;
}

export const ComboboxItem = React.forwardRef<HTMLDivElement, ComboboxItemProps>(function MosaicComboboxItem(
  { xstyle, ...rest },
  ref,
) {
  return (
    <HeadlessCombobox.Item
      ref={ref}
      {...mergeStyleProps(
        themeProps('combobox-item'),
        stylex.props(reset.base, listItem.base, styles.item, xstyle),
        rest,
      )}
    />
  );
});

export interface ComboboxSelectAllProps
  extends Omit<PrimitiveComboboxSelectAllProps, 'label' | 'children' | 'className' | 'style'>, MosaicStyleProps {
  /** Shown in the row; also drives typeahead. */
  label: string;
}

/**
 * Selects every enabled item that matches the search, or clears them once all are selected. Shows a
 * check when all are selected and a dash when some are. Renders nothing unless the Combobox is `multiple`.
 *
 * @example
 * <Combobox.Popup>
 *   <Combobox.SelectAll label='Select all' />
 *   <Combobox.Separator />
 *   <Combobox.Collection>{item => <Combobox.Item key={item.value} value={item.value}>{item.label}</Combobox.Item>}</Combobox.Collection>
 * </Combobox.Popup>
 */
export const ComboboxSelectAll = React.forwardRef<HTMLDivElement, ComboboxSelectAllProps>(
  function MosaicComboboxSelectAll({ label, xstyle, ...rest }, ref) {
    return (
      <HeadlessCombobox.SelectAll
        ref={ref}
        label={label}
        {...mergeStyleProps(
          themeProps('combobox-select-all'),
          stylex.props(reset.base, selectAllScope, listItem.base, styles.item, xstyle),
          rest,
        )}
      >
        <ComboboxLabel>{label}</ComboboxLabel>
        <Icon
          glyph={Checkmark}
          xstyle={[listItem.indicator, selectAllIndicator.checked]}
          {...themeProps('combobox-select-all-indicator', { state: 'checked' })}
        />
        <Icon
          glyph={Minus}
          xstyle={[listItem.indicator, selectAllIndicator.indeterminate]}
          {...themeProps('combobox-select-all-indicator', { state: 'indeterminate' })}
        />
      </HeadlessCombobox.SelectAll>
    );
  },
);

export type ComboboxSeparatorProps = Omit<PrimitiveComboboxSeparatorProps, 'className' | 'style'> & MosaicStyleProps;

/** A full-bleed divider between items, such as below `Combobox.SelectAll`. */
export const ComboboxSeparator = React.forwardRef<HTMLDivElement, ComboboxSeparatorProps>(
  function MosaicComboboxSeparator({ xstyle, ...rest }, ref) {
    return (
      <HeadlessCombobox.Separator
        ref={ref}
        {...mergeStyleProps(themeProps('combobox-separator'), stylex.props(reset.base, separator.base, xstyle), rest)}
      />
    );
  },
);

/** `span`, not `div`: the item's children are phrasing content. */
export type ComboboxMediaProps = MosaicComponentProps<'span'>;

/** Square leading column that centers an icon, flag or avatar, so every item's label starts on one line. */
export const ComboboxMedia = React.forwardRef<HTMLSpanElement, ComboboxMediaProps>(function MosaicComboboxMedia(
  { render, xstyle, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeStyleProps(themeProps('combobox-item-media'), stylex.props(reset.base, listItem.media, xstyle), rest),
  });
});

export type ComboboxLabelProps = MosaicComponentProps<'span'>;

/** The item's name. Takes the space between the media and whatever trails it, truncating to one line. */
export const ComboboxLabel = React.forwardRef<HTMLSpanElement, ComboboxLabelProps>(function MosaicComboboxLabel(
  { render, xstyle, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeStyleProps(
      themeProps('combobox-item-label'),
      stylex.props(reset.base, listItem.label, truncationStyles.singleLine, xstyle),
      rest,
    ),
  });
});

export type ComboboxDetailProps = MosaicComponentProps<'span'>;

/** Secondary trailing text, such as a code or count. Stays whole while the label truncates. */
export const ComboboxDetail = React.forwardRef<HTMLSpanElement, ComboboxDetailProps>(function MosaicComboboxDetail(
  { render, xstyle, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeStyleProps(themeProps('combobox-item-detail'), stylex.props(reset.base, styles.detail, xstyle), rest),
  });
});

export type ComboboxEmptyProps = MosaicComponentProps<'div'>;

export interface ComboboxItemIndicatorProps extends MosaicComponentProps<'span'> {
  keepMounted?: boolean;
}

export const ComboboxItemIndicator = React.forwardRef<HTMLSpanElement, ComboboxItemIndicatorProps>(
  function MosaicComboboxItemIndicator({ xstyle, children, keepMounted = true, ...rest }, ref) {
    return (
      <HeadlessCombobox.ItemIndicator
        ref={ref}
        keepMounted={keepMounted}
        {...mergeStyleProps(themeProps('combobox-item-indicator'), stylex.props(listItem.indicator, xstyle), rest)}
      >
        {children ?? <Icon glyph={Checkmark} />}
      </HeadlessCombobox.ItemIndicator>
    );
  },
);

export const ComboboxEmpty = React.forwardRef<HTMLDivElement, ComboboxEmptyProps>(function MosaicComboboxEmpty(
  { xstyle, ...rest },
  ref,
) {
  return (
    <HeadlessCombobox.Empty
      ref={ref}
      {...mergeStyleProps(themeProps('combobox-empty'), stylex.props(reset.base, styles.empty, xstyle), rest)}
    />
  );
});
