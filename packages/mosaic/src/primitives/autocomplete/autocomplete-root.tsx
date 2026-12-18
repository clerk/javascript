'use client';

import {
  arrow,
  autoUpdate,
  flip,
  FloatingNode,
  FloatingTree,
  offset,
  type Placement,
  size,
  useDismiss,
  useFloating,
  useFloatingNodeId,
  useFloatingParentNodeId,
  useInteractions,
  useListNavigation,
  useRole,
} from '@floating-ui/react';
import { type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useControllableState } from '../hooks/use-controllable-state';
import { useTransition } from '../hooks/use-transition';
import { PortalContext } from '../portal/portal';
import { Provider } from '../utils/context';
import { cssVars } from '../utils/css-vars';
import {
  AutocompleteContext,
  type AutocompleteContextValue,
  AutocompleteHighlightContext,
  type AutocompleteHighlightContextValue,
  AutocompleteOptionsContext,
  type AutocompleteOptionsContextValue,
} from './autocomplete-context';

export interface AutocompleteProps {
  /** Controlled input text. */
  inputValue?: string;
  defaultInputValue?: string;
  onInputValueChange?: (value: string) => void;
  /** Controlled selected value. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  placement?: Placement;
  sideOffset?: number;
  children: ReactNode;
}

function AutocompleteInner(props: AutocompleteProps) {
  const { placement: placementProp = 'bottom-start', sideOffset = 4, children, onValueChange } = props;

  const nodeId = useFloatingNodeId();

  const [open, setOpen] = useControllableState(props.open, props.defaultOpen ?? false, props.onOpenChange);

  const [inputValue, setInputValue] = useControllableState(
    props.inputValue,
    props.defaultInputValue ?? '',
    props.onInputValueChange,
  );

  const [selectedValue, setSelectedValue] = useControllableState<string | undefined>(props.value, props.defaultValue);

  const [activeId, setActiveId] = useState<string>();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [inlineMode, setInlineMode] = useState(false);

  const elementsRef = useRef<Array<HTMLElement | null>>([]);
  const isUnmountedIndex = useCallback((index: number) => elementsRef.current[index] == null, []);
  const labelsRef = useRef<Array<string | null>>([]);
  const arrowRef = useRef<SVGSVGElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const valuesByIndexRef = useRef<Map<number, string>>(new Map());
  const highlightFirstRef = useRef(false);
  const registerItem = useCallback((index: number) => {
    if (index === 0 && highlightFirstRef.current) {
      highlightFirstRef.current = false;
      setActiveIndex(0);
    }
  }, []);
  const registerSelectedIndex = useCallback((index: number, selected: boolean) => {
    if (selected) {
      setSelectedIndex(index);
    }
  }, []);

  const previousOpenRef = useRef(open);
  useEffect(() => {
    if (open && !previousOpenRef.current && selectedIndex != null) {
      setActiveIndex(selectedIndex);
    }
    if (!open) {
      highlightFirstRef.current = false;
    }
    previousOpenRef.current = open;
  }, [open, selectedIndex]);

  const {
    refs,
    floatingStyles,
    context: floatingContext,
    placement,
  } = useFloating<HTMLInputElement>({
    nodeId,
    strategy: useContext(PortalContext).strategy,
    open,
    onOpenChange: setOpen,
    placement: placementProp,
    middleware: [
      offset(sideOffset),
      flip({ padding: 5 }),
      size({
        apply({ rects, availableHeight, elements }) {
          // Only size the positioner (identified by its data-side), never the input reference.
          if (!elements.floating.hasAttribute('data-side')) {
            return;
          }
          Object.assign(elements.floating.style, {
            width: `${rects.reference.width}px`,
            maxHeight: `${availableHeight}px`,
          });
        },
        padding: 5,
      }),
      // eslint-disable-next-line react/refs -- This ref holds an imperative resource or the latest callback outside React state.
      arrow({ element: arrowRef }),
      cssVars({ sideOffset }),
    ],
    whileElementsMounted: autoUpdate,
  });

  const { mounted, transitionProps } = useTransition({
    open,
    ref: popupRef,
  });

  const dismiss = useDismiss(floatingContext, {
    escapeKey: !inlineMode,
    outsidePress: !inlineMode,
    bubbles: {
      escapeKey: inlineMode,
      outsidePress: inlineMode,
    },
  });
  const role = useRole(floatingContext, { role: 'listbox' });
  const listNav = useListNavigation(floatingContext, {
    listRef: elementsRef,
    activeIndex,
    selectedIndex,
    onNavigate: setActiveIndex,
    virtual: true,
    loop: true,
    scrollItemIntoView: true,
    disabledIndices: isUnmountedIndex,
  });

  const { getReferenceProps, getFloatingProps, getItemProps } = useInteractions([dismiss, role, listNav]);

  const handleSelect = useCallback(
    (value: string, index: number, label: string) => {
      setSelectedValue(value);
      onValueChange?.(value);
      setSelectedIndex(index);
      setInputValue(label);
      setActiveIndex(null);
      setOpen(false);
    },
    [setSelectedValue, setInputValue, setOpen, onValueChange],
  );

  const handleInputChange = useCallback(
    (value: string) => {
      setInputValue(value);
      if (value) {
        setOpen(true);
        if (elementsRef.current[0]) {
          setActiveIndex(0);
        } else {
          highlightFirstRef.current = true;
          setActiveIndex(null);
        }
      } else {
        setOpen(false);
        setActiveIndex(null);
      }
    },
    [setInputValue, setOpen],
  );

  const contextValue = useMemo<AutocompleteContextValue>(
    () => ({
      open,
      inputValue,
      selectedValue,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getReferenceProps,
      getFloatingProps,
      activeIndex,
      activeId,
      selectedIndex,
      elementsRef,
      labelsRef,
      popupRef,
      arrowRef,
      valuesByIndexRef,
      setInlineMode,
      handleSelect,
      handleInputChange,
      mounted,
      transitionProps,
    }),
    [
      open,
      inputValue,
      selectedValue,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getReferenceProps,
      getFloatingProps,
      activeIndex,
      activeId,
      selectedIndex,
      handleSelect,
      handleInputChange,
      mounted,
      transitionProps,
    ],
  );

  const optionsContextValue = useMemo<AutocompleteOptionsContextValue>(
    () => ({
      getItemProps,
      handleSelect,
      refs,
      valuesByIndexRef,
      registerSelectedIndex,
      registerItem,
      setActiveId,
    }),
    [getItemProps, handleSelect, refs, registerSelectedIndex, registerItem],
  );

  const highlightContextValue = useMemo<AutocompleteHighlightContextValue>(
    () => ({ activeIndex, selectedValue }),
    [activeIndex, selectedValue],
  );

  return (
    <FloatingNode id={nodeId}>
      <Provider
        values={[
          [AutocompleteContext, contextValue],
          [AutocompleteOptionsContext, optionsContextValue],
          [AutocompleteHighlightContext, highlightContextValue],
        ]}
      >
        {children}
      </Provider>
    </FloatingNode>
  );
}

export function AutocompleteRoot(props: AutocompleteProps) {
  const parentId = useFloatingParentNodeId();

  if (parentId === null) {
    return (
      <FloatingTree>
        <AutocompleteInner {...props} />
      </FloatingTree>
    );
  }

  return <AutocompleteInner {...props} />;
}
