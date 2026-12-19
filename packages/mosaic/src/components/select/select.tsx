'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { Checkmark } from '../../icons/glyphs/checkmark';
import { ChevronDown } from '../../icons/glyphs/chevron-down';
import { Minus } from '../../icons/glyphs/minus';
import type {
  SelectItemProps as PrimitiveSelectItemProps,
  SelectMultipleProps as PrimitiveSelectMultipleProps,
  SelectPopupProps as PrimitiveSelectPopupProps,
  SelectPortalProps,
  SelectSelectAllProps as PrimitiveSelectSelectAllProps,
  SelectSeparatorProps as PrimitiveSelectSeparatorProps,
  SelectSingleProps as PrimitiveSelectSingleProps,
} from '../../primitives/select';
import { Select as Primitive } from '../../primitives/select';
import { SelectContext } from '../../primitives/select/select-context';
import { useRender } from '../../primitives/utils';
import { useRequiredContext } from '../../primitives/utils/context';
import type { MosaicComponentProps, MosaicStyleProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { listItem } from '../../styles/list-item.styles';
import { reset } from '../../styles/reset.styles';
import { truncationStyles } from '../../styles/typography.styles';
import { AvatarContext, mediaAvatarDefaults } from '../avatar/avatar.context';
import { Button } from '../button';
import { mergeIds, useOptionalFieldControlProps, useRegisterFieldPartId } from '../field/field.context';
import { Icon } from '../icon';
import { scrollAreaRoot, scrollAreaViewport } from '../scroll-area';
import { selectAllScope } from './select.markers.stylex';
import * as slots from './select.styles';

export interface SelectItem<Value = string> {
  value: Value;
  /** Shown in the row and in the trigger once selected; also drives typeahead. */
  label: string;
  /**
   * Secondary line under the label. Rows with one are taller than the trigger, so a list with any
   * description hangs below the trigger unless `alignItemWithTrigger` says otherwise.
   */
  description?: string;
  disabled?: boolean;
}

interface SelectItemsProps<Value> {
  /**
   * Every choice. Required, unlike the primitive's: the items only mount while the listbox is
   * open, so this is what lets the closed trigger show the selected label. `Select.Popup`
   * renders them as `Select.Item`s when it is given no children.
   */
  items: SelectItem<Value>[];
}

export type SelectProps<Value = string> =
  | (Omit<PrimitiveSelectSingleProps<Value>, 'items'> & SelectItemsProps<Value>)
  | (Omit<PrimitiveSelectMultipleProps<Value>, 'items'> & SelectItemsProps<Value>);

const ItemsContext = React.createContext<SelectItem<unknown>[]>([]);

/** Holds the selection and the items; renders no element of its own. */
export function SelectRoot<Value = string>({
  items,
  alignItemWithTrigger,
  children,
  ...rest
}: SelectProps<Value>): React.ReactElement {
  const described = items.some(item => item.description !== undefined);

  return (
    <ItemsContext.Provider value={items}>
      <Primitive.Root
        items={items}
        alignItemWithTrigger={alignItemWithTrigger ?? !(described || rest.multiple)}
        {...rest}
      >
        {children}
      </Primitive.Root>
    </ItemsContext.Provider>
  );
}

interface TriggerContextValue {
  placeholder?: React.ReactNode;
  setValueIds: React.Dispatch<React.SetStateAction<string[]>>;
}

const TriggerContext = React.createContext<TriggerContextValue | null>(null);

export type SelectTriggerVariant = 'outline' | 'ghost';

export type SelectTriggerProps = Omit<MosaicComponentProps<'button'>, 'children'> & {
  /**
   * `outline` is the bordered form control; `ghost` drops the border for triggers that sit in
   * dense surfaces such as table rows.
   *
   * @default 'outline'
   */
  variant?: SelectTriggerVariant;
  /** Shown in place of the selected label while nothing is selected. */
  placeholder?: React.ReactNode;
  /**
   * Content that replaces the selected label. A function renders inside the value slot and
   * receives the selected values; anything else replaces the value slot entirely.
   */
  children?: React.ReactNode | ((value: unknown[]) => React.ReactNode);
};

/**
 * Opens the listbox and shows the selected item's label. Renders a neutral `md` `Button` by
 * default; pass `render` to supply your own element. Inside a `Field` it takes the field's id,
 * disabled, required, invalid, label, and message relationships.
 */
export const SelectTrigger = React.forwardRef<HTMLButtonElement, SelectTriggerProps>(function MosaicSelectTrigger(
  {
    variant = 'outline',
    placeholder,
    render,
    xstyle,
    children,
    id: idProp,
    disabled: disabledProp,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
    'aria-required': ariaRequired,
    ...rest
  },
  ref,
) {
  const generatedId = React.useId();
  const valueId = `${generatedId}-value`;
  const [valueIds, setValueIds] = React.useState<string[]>([]);
  const context = React.useMemo(() => ({ placeholder, setValueIds }), [placeholder]);
  const fieldProps = useOptionalFieldControlProps({
    id: idProp,
    disabled: disabledProp,
    ariaInvalid,
    ariaLabelledBy,
    ariaDescribedBy,
    labelElementType: 'span',
  });
  const id = fieldProps?.id ?? idProp ?? generatedId;
  const renderValue = typeof children === 'function' ? children : undefined;
  const content = typeof children === 'function' ? undefined : children;
  // A combobox takes no name from its content, so the value is named explicitly, after any label.
  // An `aria-label` is kept by naming the trigger itself.
  const labelledBy = fieldProps?.['aria-labelledby'] ?? ariaLabelledBy ?? (ariaLabel ? id : undefined);
  const trigger: SelectTriggerProps['render'] =
    render ??
    (props => (
      <Button
        variant={variant}
        color='neutral'
        size='md'
        xstyle={[slots.trigger.base, slots.triggerVariant[variant], valueIds.length > 0 && slots.trigger.composed]}
        {...props}
      />
    ));

  const element = (
    <Primitive.Trigger
      ref={ref}
      render={trigger}
      id={id}
      disabled={fieldProps?.disabled ?? disabledProp}
      aria-label={ariaLabel}
      aria-labelledby={mergeIds(labelledBy, ...(content == null ? [valueId] : valueIds))}
      aria-describedby={fieldProps?.['aria-describedby'] ?? ariaDescribedBy}
      aria-invalid={fieldProps?.['aria-invalid'] ?? ariaInvalid}
      aria-required={ariaRequired ?? (fieldProps?.required ? true : undefined)}
      {...mergeStyleProps(themeProps('select-trigger', { variant }), stylex.props(xstyle), rest)}
    >
      {content ?? (
        <SelectValue
          id={valueId}
          placeholder={placeholder}
        >
          {renderValue}
        </SelectValue>
      )}
      <Icon
        glyph={ChevronDown}
        {...themeProps('select-trigger-icon')}
      />
    </Primitive.Trigger>
  );
  return <TriggerContext.Provider value={content == null ? null : context}>{element}</TriggerContext.Provider>;
});

export type SelectValueProps = Omit<MosaicComponentProps<'span'>, 'children'> & {
  placeholder?: React.ReactNode;
  children?: React.ReactNode | ((value: unknown[]) => React.ReactNode);
};

export const SelectValue = React.forwardRef<HTMLSpanElement, SelectValueProps>(function MosaicSelectValue(
  { id: idProp, placeholder, xstyle, ...rest },
  ref,
) {
  const context = React.useContext(TriggerContext);
  const generatedId = React.useId();
  const renderId = React.isValidElement<{ id?: string }>(rest.render) ? rest.render.props.id : undefined;
  const id = renderId ?? idProp ?? generatedId;
  useRegisterFieldPartId(id, context?.setValueIds);

  return (
    <Primitive.Value
      ref={ref}
      id={id}
      placeholder={placeholder ?? context?.placeholder}
      {...mergeStyleProps(
        themeProps('select-value'),
        stylex.props(reset.base, truncationStyles.singleLine, slots.value.base, xstyle),
        rest,
      )}
    />
  );
});

export interface SelectPopupProps extends Omit<PrimitiveSelectPopupProps, 'className' | 'style'>, MosaicStyleProps {
  /** Container the listbox portals into. Defaults to `document.body`. */
  portalRoot?: SelectPortalProps['root'];
}

/**
 * The floating surface: portals, positions, and renders the items. Given no children it renders
 * one `Select.Item` per root `item`; pass children to compose the rows yourself. The portal and
 * the positioner are not parts a consumer composes, so they stay out of the public API.
 */
export const SelectPopup = React.forwardRef<HTMLDivElement, SelectPopupProps>(function MosaicSelectPopup(
  { portalRoot, xstyle, children, ...rest },
  ref,
) {
  const items = React.useContext(ItemsContext);
  const { alignItemWithTrigger } = useRequiredContext(SelectContext, 'Select.Root');

  return (
    <Primitive.Portal root={portalRoot}>
      <Primitive.Positioner
        {...mergeStyleProps(themeProps('select-positioner'), stylex.props(reset.base, slots.positioner.base))}
      >
        <Primitive.Popup
          ref={ref}
          {...mergeStyleProps(
            themeProps('select-popup'),
            stylex.props(
              reset.base,
              scrollAreaRoot,
              slots.popup.base,
              !alignItemWithTrigger && slots.popup.scale,
              xstyle,
            ),
            rest,
          )}
        >
          <div
            {...mergeStyleProps(
              themeProps('select-viewport'),
              stylex.props(reset.base, ...scrollAreaViewport(), slots.viewport.base),
            )}
          >
            {children ??
              items.map((item, index) => (
                <SelectItem
                  // eslint-disable-next-line react/no-array-index-key -- Values can be any type, so position is the only key; a row keeps no state that a reorder would misplace.
                  key={index}
                  {...item}
                />
              ))}
          </div>
        </Primitive.Popup>
      </Primitive.Positioner>
    </Primitive.Portal>
  );
});

export interface SelectItemProps
  extends
    Omit<PrimitiveSelectItemProps, 'label' | 'children' | 'className' | 'style'>,
    MosaicStyleProps,
    SelectItem<unknown> {
  /**
   * The row's content, composed from `Select.Media` and `Select.Content`. Without children the row
   * shows `label` and `description`.
   */
  children?: React.ReactNode;
}

interface ItemContextValue {
  setLabelIds: React.Dispatch<React.SetStateAction<string[]>>;
  setDescriptionIds: React.Dispatch<React.SetStateAction<string[]>>;
}

const ItemContext = React.createContext<ItemContextValue | null>(null);

/** A single choice: its content, and a check when it is the selection. */
export const SelectItem = React.forwardRef<HTMLButtonElement, SelectItemProps>(function MosaicSelectItem(
  { label, description, xstyle, children, ...rest },
  ref,
) {
  const [labelIds, setLabelIds] = React.useState<string[]>([]);
  const [descriptionIds, setDescriptionIds] = React.useState<string[]>([]);
  const context = React.useMemo<ItemContextValue>(() => ({ setLabelIds, setDescriptionIds }), []);
  const described = descriptionIds.length > 0;

  return (
    <Primitive.Item
      ref={ref}
      label={label}
      aria-labelledby={mergeIds(...labelIds)}
      aria-describedby={mergeIds(...descriptionIds)}
      {...mergeStyleProps(
        themeProps('select-item', { described }),
        stylex.props(
          reset.base,
          focusOutline.visible,
          listItem.base,
          slots.item.base,
          described && slots.item.described,
          xstyle,
        ),
        rest,
      )}
    >
      <ItemContext.Provider value={context}>
        {children ?? (
          <>
            <SelectContent>
              <SelectLabel>{label}</SelectLabel>
              {description !== undefined ? <SelectDescription>{description}</SelectDescription> : null}
            </SelectContent>
            <SelectItemIndicator />
          </>
        )}
      </ItemContext.Provider>
    </Primitive.Item>
  );
});

export interface SelectItemIndicatorProps extends MosaicComponentProps<'span'> {
  keepMounted?: boolean;
}

export const SelectItemIndicator = React.forwardRef<HTMLSpanElement, SelectItemIndicatorProps>(
  function MosaicSelectItemIndicator({ xstyle, children, keepMounted = true, ...rest }, ref) {
    return (
      <Primitive.ItemIndicator
        ref={ref}
        keepMounted={keepMounted}
        {...mergeStyleProps(themeProps('select-item-indicator'), stylex.props(listItem.indicator, xstyle), rest)}
      >
        {children ?? <Icon glyph={Checkmark} />}
      </Primitive.ItemIndicator>
    );
  },
);

export interface SelectSelectAllProps
  extends Omit<PrimitiveSelectSelectAllProps, 'label' | 'children' | 'className' | 'style'>, MosaicStyleProps {
  /** Shown in the row; also drives typeahead. */
  label: string;
}

/**
 * Selects every enabled item, or clears them once all are selected. Shows a check when all are
 * selected and a dash when some are. Renders nothing unless the Select is `multiple`.
 *
 * @example
 * <Select.Popup>
 *   <Select.SelectAll label='Select all' />
 *   {items.map(item => <Select.Item key={item.value} {...item} />)}
 * </Select.Popup>
 */
export const SelectSelectAll = React.forwardRef<HTMLButtonElement, SelectSelectAllProps>(function MosaicSelectSelectAll(
  { label, xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.SelectAll
      ref={ref}
      label={label}
      {...mergeStyleProps(
        themeProps('select-select-all'),
        stylex.props(reset.base, focusOutline.visible, selectAllScope, listItem.base, slots.item.base, xstyle),
        rest,
      )}
    >
      <SelectContent>
        <SelectLabel>{label}</SelectLabel>
      </SelectContent>
      <Icon
        glyph={Checkmark}
        size='md'
        xstyle={[listItem.indicator, slots.selectAllIndicator.checked]}
        {...themeProps('select-select-all-indicator', { state: 'checked' })}
      />
      <Icon
        glyph={Minus}
        size='md'
        xstyle={[listItem.indicator, slots.selectAllIndicator.indeterminate]}
        {...themeProps('select-select-all-indicator', { state: 'indeterminate' })}
      />
    </Primitive.SelectAll>
  );
});

export type SelectSeparatorProps = Omit<PrimitiveSelectSeparatorProps, 'className' | 'style'> & MosaicStyleProps;

/** A full-bleed divider between items, such as below `Select.SelectAll`. */
export const SelectSeparator = React.forwardRef<HTMLDivElement, SelectSeparatorProps>(function MosaicSelectSeparator(
  { xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.Separator
      ref={ref}
      {...mergeStyleProps(themeProps('select-separator'), stylex.props(reset.base, slots.separator.base, xstyle), rest)}
    />
  );
});

/** `span`, not `div`: the item this sits in may be a button, so its children are phrasing content. */
export type SelectMediaProps = MosaicComponentProps<'span'>;

/** Square leading column at the top of the row that holds its media (icon, image, or avatar). */
export const SelectMedia = React.forwardRef<HTMLSpanElement, SelectMediaProps>(function MosaicSelectMedia(
  { render, xstyle, ...rest },
  ref,
) {
  const trigger = React.useContext(TriggerContext);
  const element = useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeStyleProps(
      themeProps('select-item-media'),
      stylex.props(reset.base, listItem.media, trigger && slots.trigger.media, xstyle),
      { 'aria-hidden': trigger ? true : undefined },
      rest,
    ),
  });

  return <AvatarContext.Provider value={mediaAvatarDefaults}>{element}</AvatarContext.Provider>;
});

export type SelectContentProps = MosaicComponentProps<'span'>;

/** Stacks the item's label and description, taking the space beside the media. */
export const SelectContent = React.forwardRef<HTMLSpanElement, SelectContentProps>(function MosaicSelectContent(
  { render, xstyle, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeStyleProps(themeProps('select-item-content'), stylex.props(reset.base, listItem.content, xstyle), rest),
  });
});

export type SelectLabelProps = MosaicComponentProps<'span'>;

/** The item's name, on one line. */
export const SelectLabel = React.forwardRef<HTMLSpanElement, SelectLabelProps>(function MosaicSelectLabel(
  { render, xstyle, id: idProp, ...rest },
  ref,
) {
  const context = React.useContext(ItemContext);
  const generatedId = React.useId();
  const id = idProp ?? generatedId;
  useRegisterFieldPartId(id, context?.setLabelIds);

  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('select-item-label'),
        stylex.props(reset.base, truncationStyles.singleLine, xstyle),
        rest,
      ),
      id,
    },
  });
});

export type SelectDescriptionProps = MosaicComponentProps<'span'>;

/** Secondary line under the label. Describes the item without joining its name. */
export const SelectDescription = React.forwardRef<HTMLSpanElement, SelectDescriptionProps>(
  function MosaicSelectDescription({ render, xstyle, id: idProp, ...rest }, ref) {
    const context = React.useContext(ItemContext);
    const generatedId = React.useId();
    const id = idProp ?? generatedId;
    useRegisterFieldPartId(id, context?.setDescriptionIds);

    return useRender({
      defaultTagName: 'span',
      render,
      ref,
      props: {
        ...mergeStyleProps(
          themeProps('select-item-description'),
          stylex.props(reset.base, listItem.description, xstyle),
          rest,
        ),
        id,
      },
    });
  },
);
