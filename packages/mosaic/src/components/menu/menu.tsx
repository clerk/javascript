'use client';

import { inertProps } from '@clerk/shared/inert';
import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { Checkmark } from '../../icons/glyphs/checkmark';
import { EllipsisHorizontal } from '../../icons/glyphs/ellipsis-horizontal';
import { MagnifyingGlass } from '../../icons/glyphs/magnifying-glass';
import { X } from '../../icons/glyphs/x';
import type {
  MenuCheckboxItemIndicatorProps as PrimitiveMenuCheckboxItemIndicatorProps,
  MenuCheckboxItemProps as PrimitiveMenuCheckboxItemProps,
  MenuCollectionProps,
  MenuItemProps as PrimitiveMenuItemProps,
  MenuPopupProps as PrimitiveMenuPopupProps,
  MenuPortalProps,
  MenuProps,
  MenuRadioGroupProps as PrimitiveMenuRadioGroupProps,
  MenuRadioItemIndicatorProps as PrimitiveMenuRadioItemIndicatorProps,
  MenuRadioItemProps as PrimitiveMenuRadioItemProps,
  MenuSeparatorProps as PrimitiveMenuSeparatorProps,
} from '../../primitives/menu';
import { Menu as Primitive } from '../../primitives/menu';
import { useMenuContext } from '../../primitives/menu/menu-context';
import { useRender } from '../../primitives/utils';
import type { MosaicComponentProps, MosaicStyleProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { listItem } from '../../styles/list-item.styles';
import { reset } from '../../styles/reset.styles';
import { truncationStyles } from '../../styles/typography.styles';
import { Button } from '../button';
import { CheckboxContext } from '../checkbox/checkbox.context';
import { Icon } from '../icon';
import { sizes as inputSizes, styles as inputStyles } from '../input/input.styles';
import { RadioContext } from '../radio/radio.context';
import { scrollAreaRoot, scrollAreaViewport } from '../scroll-area';
import { menuIndicatorScope } from './menu.markers.stylex';
import * as slots from './menu.styles';

export type { MenuCollectionProps, MenuProps };

export type MenuTriggerProps = MosaicComponentProps<'button'> & {
  /**
   * Keeps a disabled default trigger in the tab order, marked `aria-disabled`. Applies to the
   * default `Button` only; a `render` trigger handles its own disabled state.
   *
   * @default false
   */
  focusableWhenDisabled?: boolean;
};

/**
 * Opens the menu. Renders a ghost `Button` holding an ellipsis glyph by default;
 * pass `children` for a labelled trigger, or `render` to supply your own element.
 */
export const MenuTrigger = React.forwardRef<HTMLButtonElement, MenuTriggerProps>(function MosaicMenuTrigger(
  { render, xstyle, children, focusableWhenDisabled, ...rest },
  ref,
) {
  const trigger: MenuTriggerProps['render'] =
    render ??
    (props => (
      <Button
        color='neutral'
        variant='ghost'
        size='sm'
        shape={children ? 'default' : 'square'}
        focusableWhenDisabled={focusableWhenDisabled}
        {...props}
      />
    ));

  return (
    <Primitive.Trigger
      ref={ref}
      render={trigger}
      {...mergeStyleProps(themeProps('menu-trigger'), stylex.props(xstyle), rest)}
    >
      {children ?? <Icon glyph={EllipsisHorizontal} />}
    </Primitive.Trigger>
  );
});

export interface MenuPopupProps extends Omit<PrimitiveMenuPopupProps, 'className' | 'style'>, MosaicStyleProps {
  /** Container the menu portals into. Defaults to `document.body`. */
  portalRoot?: MenuPortalProps['root'];
}

/**
 * The floating surface: portals, positions, and renders the menu items. The portal and the
 * positioner are not parts a consumer composes, so they stay out of the public API.
 */
export const MenuPopup = React.forwardRef<HTMLDivElement, MenuPopupProps>(function MosaicMenuPopup(
  { portalRoot, xstyle, children, ...rest },
  ref,
) {
  const { hasInput } = useMenuContext();

  return (
    <Primitive.Portal root={portalRoot}>
      <Primitive.Positioner
        {...mergeStyleProps(themeProps('menu-positioner'), stylex.props(reset.base, slots.positioner.base))}
      >
        <Primitive.Popup
          ref={ref}
          {...mergeStyleProps(
            themeProps('menu-popup'),
            stylex.props(reset.base, scrollAreaRoot, slots.popup.base, xstyle),
            rest,
          )}
        >
          <div
            {...mergeStyleProps(
              themeProps('menu-viewport'),
              stylex.props(
                reset.base,
                ...(hasInput ? [slots.filteringViewport.base] : [...scrollAreaViewport(), slots.viewport.base]),
              ),
            )}
          >
            {children}
          </div>
        </Primitive.Popup>
      </Primitive.Positioner>
    </Primitive.Portal>
  );
});

/** `span`, not `div`: the item this sits in is a button, so its children are phrasing content. */
export type MenuMediaProps = MosaicComponentProps<'span'>;

/**
 * Square column at either end of the row that centers its content (icon, image, avatar, spinner),
 * so every item's text lines up whatever each one leads or trails with.
 */
export const MenuMedia = React.forwardRef<HTMLSpanElement, MenuMediaProps>(function MosaicMenuMedia(
  { render, xstyle, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeStyleProps(themeProps('menu-item-media'), stylex.props(reset.base, listItem.media, xstyle), rest),
    },
  });
});

/** `span`, not `div`: the item this sits in is a button, so its children are phrasing content. */
export type MenuLabelProps = MosaicComponentProps<'span'>;

/**
 * The item's text. Takes the space between the media and whatever trails it, and truncates to one
 * line rather than pushing the menu wide. `Menu.Item` does not render its `label`, so every item
 * needs its text in this.
 */
export const MenuLabel = React.forwardRef<HTMLSpanElement, MenuLabelProps>(function MosaicMenuLabel(
  { render, xstyle, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('menu-item-label'),
        stylex.props(reset.base, listItem.label, truncationStyles.singleLine, xstyle),
        rest,
      ),
    },
  });
});

export interface MenuItemProps extends Omit<PrimitiveMenuItemProps, 'className' | 'style'>, MosaicStyleProps {
  /** Semantic color of the action. */
  color?: 'neutral' | 'negative';
  /**
   * The row's content, composed from `Menu.Media` and `Menu.Label`. Required, and text goes in
   * `Menu.Label` rather than straight in here: a bare text node is not a flex item the row can
   * size, so it neither lines up with the other rows nor truncates.
   */
  children: React.ReactNode;
}

/**
 * A single menu action. `label` is the text typeahead matches on and is neither rendered nor the
 * accessible name; what the row shows and announces is whatever `Menu.Media` and `Menu.Label` are
 * composed into it.
 */
export const MenuItem = React.forwardRef<HTMLButtonElement, MenuItemProps>(function MosaicMenuItem(
  { color = 'neutral', label, xstyle, children, ...rest },
  ref,
) {
  return (
    <Primitive.Item
      ref={ref}
      label={label}
      {...mergeStyleProps(
        themeProps('menu-item', { color }),
        stylex.props(
          reset.base,
          focusOutline.visible,
          listItem.base,
          slots.item.base,
          color === 'negative' && slots.item.negative,
          xstyle,
        ),
        rest,
      )}
    >
      {children}
    </Primitive.Item>
  );
});

export interface MenuCheckboxItemProps
  extends Omit<PrimitiveMenuCheckboxItemProps, 'className' | 'style'>, MosaicStyleProps {
  /** The row's content, composed from `Menu.Media`, `Menu.Label` and `Menu.CheckboxItemIndicator`. */
  children: React.ReactNode;
}

/**
 * A menu item that toggles a setting on and off, announced through `aria-checked`. Keeps the menu
 * open on click unless `closeOnClick` is set.
 */
export const MenuCheckboxItem = React.forwardRef<HTMLButtonElement, MenuCheckboxItemProps>(
  function MosaicMenuCheckboxItem({ xstyle, ...rest }, ref) {
    return (
      <Primitive.CheckboxItem
        ref={ref}
        {...mergeStyleProps(
          themeProps('menu-checkbox-item'),
          stylex.props(reset.base, focusOutline.visible, listItem.base, slots.item.base, xstyle),
          rest,
        )}
      />
    );
  },
);

export type MenuRadioGroupProps = Omit<PrimitiveMenuRadioGroupProps, 'className' | 'style'> & MosaicStyleProps;

/** Holds the value of the `Menu.RadioItem`s inside it. Name it with `aria-label`. */
export const MenuRadioGroup = React.forwardRef<HTMLDivElement, MenuRadioGroupProps>(function MosaicMenuRadioGroup(
  { xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.RadioGroup
      ref={ref}
      {...mergeStyleProps(
        themeProps('menu-radio-group'),
        stylex.props(reset.base, slots.radioGroup.base, xstyle),
        rest,
      )}
    />
  );
});

export interface MenuRadioItemProps extends Omit<PrimitiveMenuRadioItemProps, 'className' | 'style'>, MosaicStyleProps {
  /** The row's content, composed from `Menu.Media`, `Menu.Label` and `Menu.RadioItemIndicator`. */
  children: React.ReactNode;
}

/**
 * A menu item that picks its `Menu.RadioGroup`'s value, announced through `aria-checked`. Keeps the
 * menu open on click unless `closeOnClick` is set.
 */
export const MenuRadioItem = React.forwardRef<HTMLButtonElement, MenuRadioItemProps>(function MosaicMenuRadioItem(
  { xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.RadioItem
      ref={ref}
      {...mergeStyleProps(
        themeProps('menu-radio-item'),
        stylex.props(reset.base, focusOutline.visible, listItem.base, slots.item.base, xstyle),
        rest,
      )}
    />
  );
});

export type MenuCheckboxItemIndicatorProps = Omit<PrimitiveMenuCheckboxItemIndicatorProps, 'className' | 'style'> &
  MosaicStyleProps;

/** Square column with a check in the secondary icon color, in every row and shown only while its `Menu.CheckboxItem` is checked. */
export const MenuCheckboxItemIndicator = React.forwardRef<HTMLSpanElement, MenuCheckboxItemIndicatorProps>(
  function MosaicMenuCheckboxItemIndicator({ xstyle, children, keepMounted = true, render, ...rest }, ref) {
    return (
      <Primitive.CheckboxItemIndicator
        ref={ref}
        keepMounted={keepMounted}
        render={
          render ??
          ((props, { checked, disabled }) => (
            <span
              {...props}
              {...inertProps(true)}
            >
              <CheckboxContext.Provider value={{ checked, disabled, readOnly: true, size: 'sm' }}>
                {props.children}
              </CheckboxContext.Provider>
            </span>
          ))
        }
        {...mergeStyleProps(
          themeProps('menu-checkbox-item-indicator'),
          stylex.props(reset.base, menuIndicatorScope, listItem.media, slots.indicator.base, xstyle),
          rest,
        )}
      >
        {children ?? (
          <Icon
            glyph={Checkmark}
            xstyle={slots.indicator.check}
          />
        )}
      </Primitive.CheckboxItemIndicator>
    );
  },
);

export type MenuRadioItemIndicatorProps = Omit<PrimitiveMenuRadioItemIndicatorProps, 'className' | 'style'> &
  MosaicStyleProps;

/** Square column with a check in the secondary icon color, in every row and shown only while its `Menu.RadioItem` is checked. */
export const MenuRadioItemIndicator = React.forwardRef<HTMLSpanElement, MenuRadioItemIndicatorProps>(
  function MosaicMenuRadioItemIndicator({ xstyle, children, keepMounted = true, render, ...rest }, ref) {
    return (
      <Primitive.RadioItemIndicator
        ref={ref}
        keepMounted={keepMounted}
        render={
          render ??
          ((props, { checked, disabled }) => (
            <span
              {...props}
              {...inertProps(true)}
            >
              <RadioContext.Provider value={{ checked, disabled, readOnly: true, size: 'sm' }}>
                {props.children}
              </RadioContext.Provider>
            </span>
          ))
        }
        {...mergeStyleProps(
          themeProps('menu-radio-item-indicator'),
          stylex.props(reset.base, menuIndicatorScope, listItem.media, slots.indicator.base, xstyle),
          rest,
        )}
      >
        {children ?? (
          <Icon
            glyph={Checkmark}
            xstyle={slots.indicator.check}
          />
        )}
      </Primitive.RadioItemIndicator>
    );
  },
);

export type MenuSeparatorProps = Omit<PrimitiveMenuSeparatorProps, 'className' | 'style'> & MosaicStyleProps;

/** A full-bleed divider between groups of items. */
export const MenuSeparator = React.forwardRef<HTMLDivElement, MenuSeparatorProps>(function MosaicMenuSeparator(
  { xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.Separator
      ref={ref}
      {...mergeStyleProps(themeProps('menu-separator'), stylex.props(reset.base, slots.separator.base, xstyle), rest)}
    />
  );
});

export type MenuInputGroupProps = MosaicComponentProps<'label'>;

/**
 * The full-width search row above the items: a search icon, then `Menu.Input` and `Menu.Clear`.
 * A `label`, so pressing the icon focuses the input.
 */
export const MenuInputGroup = React.forwardRef<HTMLLabelElement, MenuInputGroupProps>(function MosaicMenuInputGroup(
  { render, xstyle, children, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'label',
    render,
    ref,
    props: mergeStyleProps(themeProps('menu-input-group'), stylex.props(reset.base, slots.search.row, xstyle), {
      ...rest,
      children: (
        <>
          <span {...stylex.props(reset.base, slots.search.icon)}>
            <Icon glyph={MagnifyingGlass} />
          </span>
          {children}
        </>
      ),
    }),
  });
});

export type MenuInputProps = Omit<MosaicComponentProps<'input'>, 'value' | 'defaultValue'>;

/** Searches the root's `items` as the user types. Name it with `aria-label`. */
export const MenuInput = React.forwardRef<HTMLInputElement, MenuInputProps>(function MosaicMenuInput(
  { xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.Input
      ref={ref}
      {...mergeStyleProps(
        themeProps('menu-input'),
        stylex.props(reset.base, inputStyles.base, inputSizes.md, inputStyles.ghost, slots.search.input, xstyle),
        rest,
      )}
    />
  );
});

export type MenuClearProps = MosaicComponentProps<'button'>;

/** Clears `Menu.Input`, shown only while it has text and holding its space while hidden so the menu keeps its width. Renders a transparent `Button` with an X by default. Name it with `aria-label`. */
export const MenuClear = React.forwardRef<HTMLButtonElement, MenuClearProps>(function MosaicMenuClear(
  { xstyle, render, children, ...rest },
  ref,
) {
  return (
    <Primitive.Clear
      ref={ref}
      keepMounted
      render={
        render ??
        (props => (
          <Button
            xstyle={slots.search.clear}
            {...props}
          />
        ))
      }
      {...mergeStyleProps(themeProps('menu-clear'), stylex.props(xstyle), rest)}
    >
      {children ?? <Icon glyph={X} />}
    </Primitive.Clear>
  );
});

export type MenuListProps = MosaicComponentProps<'div'>;

/** Holds the items when the menu has a `Menu.Input`. */
export const MenuList = React.forwardRef<HTMLDivElement, MenuListProps>(function MosaicMenuList(
  { xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.List
      ref={ref}
      {...mergeStyleProps(
        themeProps('menu-list'),
        stylex.props(reset.base, ...scrollAreaViewport(), slots.list.base, xstyle),
        rest,
      )}
    />
  );
});

export type MenuEmptyProps = MosaicComponentProps<'div'>;

/** Shows its children when no item matches the query. Keep it mounted, so screen readers announce the change. */
export const MenuEmpty = React.forwardRef<HTMLDivElement, MenuEmptyProps>(function MosaicMenuEmpty(
  { xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.Empty
      ref={ref}
      {...mergeStyleProps(themeProps('menu-empty'), stylex.props(reset.base, slots.empty.base, xstyle), rest)}
    />
  );
});

// Renders no element of its own; re-exported unchanged so the state provider sits
// alongside the styled parts.
const MenuRoot = Primitive.Root;
export { MenuRoot };

export const MenuCollection = Primitive.Collection;
