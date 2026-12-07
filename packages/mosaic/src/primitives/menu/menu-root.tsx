'use client';

import {
  arrow,
  autoUpdate,
  type ElementProps,
  flip,
  FloatingNode,
  FloatingTree,
  offset,
  type Placement,
  safePolygon,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useFloatingNodeId,
  useFloatingParentNodeId,
  useFloatingTree,
  useHover,
  useInteractions,
  useListNavigation,
  useRole,
  useTypeahead,
} from '@floating-ui/react';
import { isVirtualPointerEvent } from '@floating-ui/react/utils';
import { type ReactNode, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { useDirection } from '../direction-provider';
import { useControllableState } from '../hooks/use-controllable-state';
import { useReturnFocus } from '../hooks/use-return-focus';
import { useTransition } from '../hooks/use-transition';
import { cssVars } from '../utils/css-vars';
import { isHoverOpen } from '../utils/interaction-modality';
import { matchSorter } from '../utils/match-sorter';
import { resolveSideOffset, type SideOffset } from '../utils/side-offset';
import { MenuContext, type MenuContextValue } from './menu-context';

interface MenuItemsProps<Item> {
  /** Every item. `Collection` renders the ones that match the text in `Menu.Input`, best match first, and `Empty` shows when none do. */
  items: readonly Item[];
  itemToStringLabel: (item: Item) => string;
  /** The items `Collection` renders, in order, in place of the root's own matching. */
  filteredItems?: readonly Item[];
}

interface MenuNoItemsProps {
  items?: undefined;
  itemToStringLabel?: undefined;
  filteredItems?: undefined;
}

export type MenuProps<Item = unknown> = MenuBaseProps & (MenuItemsProps<Item> | MenuNoItemsProps);

interface MenuBaseProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  placement?: Placement;
  /**
   * The gap between the trigger and the menu, in px. `{ x, y }` gives the horizontal and vertical
   * placements a gap each, for a menu that can flip between the two axes.
   */
  sideOffset?: SideOffset;
  /**
   * Where the menu goes when `placement` does not fit, in the order it tries them. Defaults to the
   * opposite side. A menu opened from inside another floating surface wants this: the opposite side
   * is that surface, so it has to be given somewhere else to land.
   */
  fallbackPlacements?: Placement[];
  /**
   * Opens the menu when a mouse rests on the trigger, and closes it when the mouse leaves for
   * somewhere other than the menu. A press still opens it, and keeps a hover-opened menu open.
   * Submenus open on hover regardless.
   *
   * @default false
   */
  openOnHover?: boolean;
  /** The text in `Menu.Input`. The menu clears it once it has closed. */
  inputValue?: string;
  /** @default '' */
  defaultInputValue?: string;
  onInputValueChange?: (value: string) => void;
  children: ReactNode;
}

function useHoverLock(open: boolean, isNested: boolean) {
  const [hoverEnabled, setHoverEnabled] = useState(true);
  if (!open && !hoverEnabled) {
    setHoverEnabled(true);
  }
  const hoverLock = useMemo<ElementProps>(
    () => ({
      floating: {
        onMouseMove() {
          if (isNested) {
            setHoverEnabled(false);
          }
        },
        onClick() {
          setHoverEnabled(false);
        },
      },
    }),
    [isNested],
  );
  return { hoverEnabled, hoverLock };
}

function useHighlightBestMatch(inputValue: string, open: boolean, setActiveIndex: (index: number | null) => void) {
  const [queriedValue, setQueriedValue] = useState(inputValue);
  if (queriedValue !== inputValue) {
    setQueriedValue(inputValue);
    setActiveIndex(open ? 0 : null);
  }
}

function MenuInner<Item>(props: MenuProps<Item>) {
  const { placement: placementProp, sideOffset, fallbackPlacements, openOnHover = false, children } = props;

  const parentContext = useContext(MenuContext);
  const tree = useFloatingTree();
  const nodeId = useFloatingNodeId();
  const parentId = useFloatingParentNodeId();
  // A submenu, not merely a menu inside some other floating element. A menu rendered in a popover
  // has a parent node id too, and treating that as nesting makes it hover-open, side-placed, and
  // unclickable by mouse.
  const isNested = parentId != null && parentContext != null;
  const direction = useDirection();

  const [open, setOpen] = useControllableState(props.open, props.defaultOpen ?? false, props.onOpenChange);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const [inputValue, setInputValue] = useControllableState(
    props.inputValue,
    props.defaultInputValue ?? '',
    props.onInputValueChange,
  );
  useHighlightBestMatch(inputValue, open, setActiveIndex);
  const [hasInput, setHasInput] = useState(false);
  const { items, itemToStringLabel, filteredItems: filteredItemsProp } = props;
  const filteredItems = useMemo(() => {
    if (!items) {
      return [];
    }
    return filteredItemsProp ?? matchSorter(items, inputValue, item => [itemToStringLabel(item)]);
  }, [items, itemToStringLabel, filteredItemsProp, inputValue]);
  const isFiltering = items !== undefined && inputValue !== '';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const focusInput = useCallback(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const listId = useId();
  const generatedTriggerId = useId();
  const [consumerTriggerId, setTriggerId] = useState<string | null>(null);
  const triggerId = consumerTriggerId ?? generatedTriggerId;

  const elementsRef = useRef<Array<HTMLElement | null>>([]);
  const labelsRef = useRef<Array<string | null>>([]);
  const arrowRef = useRef<SVGSVGElement | null>(null);
  const pressPointerTypeRef = useRef<string | null>(null);
  const touchPressRef = useRef(false);
  const openFrameRef = useRef<number | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);

  const requestedPlacement = placementProp ?? (isNested ? 'right-start' : 'bottom-start');
  const [lockedPlacement, setLockedPlacement] = useState<Placement | null>(null);
  const resolvedPlacement = lockedPlacement ?? requestedPlacement;
  const resolvedOffset = sideOffset ?? (isNested ? 0 : 4);

  const {
    refs,
    floatingStyles,
    context: floatingContext,
    placement,
  } = useFloating<HTMLButtonElement>({
    nodeId,
    open,
    onOpenChange: setOpen,
    placement: resolvedPlacement,
    middleware: [
      offset(state => ({
        mainAxis: resolveSideOffset(resolvedOffset, state.placement),
        alignmentAxis: isNested ? -4 : 0,
      })),
      flip({ fallbackPlacements, crossAxis: 'alignment', padding: 5 }),
      shift({ padding: 5 }),
      // eslint-disable-next-line react/refs -- This ref holds an imperative resource or the latest callback outside React state.
      arrow({ element: arrowRef }),
      cssVars({ sideOffset: resolvedOffset }),
    ],
    whileElementsMounted: autoUpdate,
  });

  const returnFocusRef = useReturnFocus(floatingContext);

  const { mounted, transitionProps } = useTransition({
    open,
    ref: popupRef,
  });

  if (!mounted && lockedPlacement !== null) {
    setLockedPlacement(null);
  }
  if (items !== undefined && mounted && floatingContext.isPositioned && placement !== resolvedPlacement) {
    setLockedPlacement(placement);
  }

  const wasMountedRef = useRef(mounted);
  useEffect(() => {
    const unmounted = wasMountedRef.current && !mounted;
    wasMountedRef.current = mounted;
    if (unmounted && inputValue !== '') {
      setInputValue('');
    }
  }, [mounted, inputValue, setInputValue]);

  const { hoverEnabled, hoverLock } = useHoverLock(open, isNested);
  const hover = useHover(floatingContext, {
    enabled: hoverEnabled && (isNested || openOnHover),
    delay: { open: 75 },
    mouseOnly: !isNested,
    handleClose: safePolygon({ blockPointerEvents: true }),
  });
  const click = useClick(floatingContext, {
    event: 'mousedown',
    toggle: !isNested,
    ignoreMouse: true,
  });
  const mousePress = useMemo<ElementProps>(
    () => ({
      reference: {
        onPointerDown(event: React.PointerEvent) {
          pressPointerTypeRef.current = event.pointerType;
          touchPressRef.current =
            (event.pointerType === 'touch' || event.pointerType === 'pen') && !isVirtualPointerEvent(event.nativeEvent);
        },
        onMouseDown(event: React.MouseEvent) {
          const pointerType = pressPointerTypeRef.current;
          pressPointerTypeRef.current = null;
          if (isNested || event.button !== 0 || (pointerType !== 'mouse' && pointerType !== 'pen')) {
            return;
          }
          if (openFrameRef.current !== null) {
            cancelAnimationFrame(openFrameRef.current);
            openFrameRef.current = null;
            return;
          }
          if (open && !isHoverOpen(floatingContext)) {
            floatingContext.onOpenChange(false, event.nativeEvent, 'click');
            return;
          }
          // Safari blurs an already-focused button on press, moving focus to its nearest focusable
          // ancestor. Opening now lets that blur reach the open menu and close it, so open on the
          // next frame, after the press has settled, as Base UI's `useClick` does.
          const nativeEvent = event.nativeEvent;
          openFrameRef.current = requestAnimationFrame(() => {
            openFrameRef.current = null;
            flushSync(() => floatingContext.onOpenChange(true, nativeEvent, 'click'));
          });
        },
      },
    }),
    [floatingContext, isNested, open],
  );
  const baseRole = useRole(floatingContext, { role: hasInput ? 'dialog' : 'menu' });
  // `useRole` decides submenu-ness from the floating tree alone, so a menu inside a popover gets
  // `role="menuitem"` on its trigger with no parent menu to be an item of. `isNested` is the real answer.
  const role = useMemo(() => {
    if (isNested) {
      return baseRole;
    }
    const reference = { ...baseRole.reference };
    delete reference.role;
    return { ...baseRole, reference };
  }, [baseRole, isNested]);
  // Escape must not bubble: it closes this menu and leaves whatever it sits inside — a parent menu,
  // or a popover — open. An outside press is the opposite, and dismisses the whole stack.
  const dismiss = useDismiss(floatingContext, { bubbles: { escapeKey: false, outsidePress: true } });
  const listNavigation = useListNavigation(floatingContext, {
    listRef: elementsRef,
    activeIndex,
    nested: isNested,
    rtl: direction === 'rtl',
    virtual: hasInput,
    selectedIndex: hasInput && activeIndex == null ? -1 : undefined,
    onNavigate: setActiveIndex,
  });
  const typeahead = useTypeahead(floatingContext, {
    enabled: !hasInput,
    listRef: labelsRef,
    onMatch: open ? setActiveIndex : undefined,
    activeIndex,
  });

  const { getReferenceProps, getFloatingProps, getItemProps } = useInteractions([
    hover,
    hoverLock,
    click,
    mousePress,
    role,
    dismiss,
    listNavigation,
    typeahead,
  ]);

  useEffect(
    () => () => {
      if (openFrameRef.current !== null) {
        cancelAnimationFrame(openFrameRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!tree) {
      return;
    }

    function handleTreeClick() {
      setOpen(false);
    }

    function onSubMenuOpen(event: { nodeId: string; parentId: string }) {
      if (event.nodeId !== nodeId && event.parentId === parentId) {
        setOpen(false);
      }
    }

    function onItemHover(event: { nodeId: string | undefined; target: Element }) {
      if (event.nodeId === parentId && event.target !== refs.domReference.current) {
        setOpen(false);
      }
    }

    tree.events.on('click', handleTreeClick);
    tree.events.on('menuopen', onSubMenuOpen);
    tree.events.on('itemhover', onItemHover);

    return () => {
      tree.events.off('click', handleTreeClick);
      tree.events.off('menuopen', onSubMenuOpen);
      tree.events.off('itemhover', onItemHover);
    };
  }, [tree, nodeId, parentId, setOpen, refs]);

  useEffect(() => {
    if (open && tree) {
      tree.events.emit('menuopen', { parentId, nodeId });
    }
  }, [tree, open, nodeId, parentId]);

  const contextValue = useMemo<MenuContextValue>(
    () => ({
      open,
      nodeId,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getReferenceProps,
      getFloatingProps,
      getItemProps,
      activeIndex,
      setActiveIndex,
      elementsRef,
      labelsRef,
      arrowRef,
      popupRef,
      returnFocusRef,
      touchPressRef,
      isNested,
      mounted,
      transitionProps,
      parentContext,
      inputValue,
      setInputValue,
      filteredItems,
      isFiltering,
      hasInput,
      setHasInput,
      inputRef,
      focusInput,
      listId,
      triggerId,
      setTriggerId,
      activeItemId,
      setActiveItemId,
    }),
    [
      open,
      nodeId,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getReferenceProps,
      getFloatingProps,
      getItemProps,
      activeIndex,
      returnFocusRef,
      isNested,
      mounted,
      transitionProps,
      parentContext,
      inputValue,
      setInputValue,
      filteredItems,
      isFiltering,
      hasInput,
      listId,
      triggerId,
      activeItemId,
      focusInput,
    ],
  );

  return (
    <FloatingNode id={nodeId}>
      <MenuContext.Provider value={contextValue}>{children}</MenuContext.Provider>
    </FloatingNode>
  );
}

export function MenuRoot<Item>(props: MenuProps<Item>) {
  const parentId = useFloatingParentNodeId();

  if (parentId === null) {
    return (
      <FloatingTree>
        <MenuInner {...props} />
      </FloatingTree>
    );
  }

  return <MenuInner {...props} />;
}
