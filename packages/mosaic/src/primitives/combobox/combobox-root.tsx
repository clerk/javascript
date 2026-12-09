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
  useClick,
  useDismiss,
  useFloating,
  useFloatingNodeId,
  useFloatingParentNodeId,
  useInteractions,
  useListNavigation,
  useRole,
} from '@floating-ui/react';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ChipListProvider } from '../chip/chip-context';
import { useChipList } from '../chip/use-chip-list';
import { useControllableState } from '../hooks/use-controllable-state';
import { useTransition } from '../hooks/use-transition';
import { cssVars } from '../utils/css-vars';
import {
  ComboboxContext,
  type ComboboxContextValue,
  ComboboxHighlightContext,
  type ComboboxHighlightContextValue,
  ComboboxItemsContext,
  type ComboboxItemsContextValue,
} from './combobox-context';

interface ComboboxItemsProps<Item> {
  /** Every item. `Collection` renders the ones that match the search and `Empty` shows when none do. */
  items: readonly Item[];
  itemToStringLabel: (item: Item) => string;
}

interface ComboboxNoItemsProps {
  items?: undefined;
  itemToStringLabel?: undefined;
}

export type ComboboxProps<Item = unknown> = ComboboxBaseProps &
  (ComboboxItemsProps<Item> | ComboboxNoItemsProps) &
  (ComboboxSingleProps | ComboboxMultipleProps);

interface ComboboxSingleProps {
  multiple?: false;
  /** Controlled selected value. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
}

interface ComboboxMultipleProps {
  /** Lets several items be selected. Picking an item toggles it; render the selection with `Chips`. */
  multiple: true;
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  /** How many values can be selected. Once reached, the unselected items are disabled. */
  maxSelected?: number;
}

const EMPTY: string[] = [];

function isMaxReached(props: ComboboxSingleProps | ComboboxMultipleProps, count: number): boolean {
  return props.multiple === true && props.maxSelected !== undefined && count >= props.maxSelected;
}

function toValues(value: string | null | undefined): string[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  return value === null ? EMPTY : [value];
}

interface ComboboxBaseProps {
  /** Controlled input text. */
  inputValue?: string;
  defaultInputValue?: string;
  onInputValueChange?: (value: string) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  placement?: Placement;
  sideOffset?: number;
  children: ReactNode;
  /** Separate search input inside another surface. Bind open to that surface. */
  inline?: boolean;
  /** Opens the popup when the input is clicked. Has no effect with `inline`. */
  openOnInputClick?: boolean;
  disabled?: boolean;
}

function ComboboxInner<Item>(props: ComboboxProps<Item>) {
  const { placement: placementProp = 'bottom-start', sideOffset = 4, children, disabled = false } = props;

  const nodeId = useFloatingNodeId();

  const [open, setOpenState] = useControllableState(props.open, props.defaultOpen ?? false, props.onOpenChange);

  const [inputValue, setInputValue] = useControllableState(
    props.inputValue,
    props.defaultInputValue ?? '',
    props.onInputValueChange,
  );

  const multiple = props.multiple === true;
  const singleValue = props.multiple ? undefined : props.value;
  const controlledSingle = useMemo(() => toValues(singleValue), [singleValue]);
  const [selectedValues, setSelectedValuesState] = useControllableState<string[]>(
    props.multiple ? props.value : controlledSingle,
    (props.multiple ? props.defaultValue : toValues(props.defaultValue)) ?? EMPTY,
  );
  const onSingleValueChange = props.multiple ? undefined : props.onValueChange;
  const onMultipleValueChange = props.multiple ? props.onValueChange : undefined;
  const setSelectedValues = useCallback(
    (next: string[]) => {
      setSelectedValuesState(next);
      onSingleValueChange?.(next[0] ?? null);
      onMultipleValueChange?.(next);
    },
    [setSelectedValuesState, onSingleValueChange, onMultipleValueChange],
  );
  const selectedValue = multiple ? null : (selectedValues[0] ?? null);
  const maxReached = isMaxReached(props, selectedValues.length);
  const maxSelected = props.multiple ? props.maxSelected : undefined;

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [inlineMode, setInlineMode] = useState(false);
  const [queryChanged, setQueryChanged] = useState(false);
  const initialValue = props.multiple ? null : (props.value ?? props.defaultValue);
  const labelsByValueRef = useRef(
    new Map<string, string>(
      initialValue != null && props.defaultInputValue !== undefined ? [[initialValue, props.defaultInputValue]] : [],
    ),
  );

  const highlightFirstRef = useRef(false);

  const setOpen = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setQueryChanged(false);
      }
      setOpenState(nextOpen);
    },
    [setOpenState],
  );

  useEffect(() => {
    if (!open) {
      // eslint-disable-next-line react/set-state-in-effect -- Reset the query flag when the controlled selection changes.
      setQueryChanged(false);
      highlightFirstRef.current = false;
    }
    if (open) {
      return;
    }
    const label =
      props.inline || selectedValue === null ? '' : (labelsByValueRef.current.get(selectedValue) ?? selectedValue);
    if (inputValue !== label) {
      setInputValue(label);
    }
  }, [open, props.inline, selectedValue, selectedIndex, inputValue, setInputValue]);

  // eslint-disable-next-line react/refs -- This ref holds an imperative resource or the latest callback outside React state.
  const selectedLabel = selectedValue === null ? '' : (labelsByValueRef.current.get(selectedValue) ?? selectedValue);
  const filterQuery = !queryChanged && inputValue === selectedLabel ? '' : inputValue;
  const { items, itemToStringLabel } = props;
  const filteredItems = useMemo(() => {
    if (!items) {
      return [];
    }
    const query = filterQuery.trim().toLocaleLowerCase();
    return query ? items.filter(item => itemToStringLabel(item).toLocaleLowerCase().includes(query)) : items;
  }, [items, itemToStringLabel, filterQuery]);

  const elementsRef = useRef<Array<HTMLElement | null>>([]);
  const isUnmountedIndex = useCallback((index: number) => elementsRef.current[index] == null, []);
  const labelsRef = useRef<Array<string | null>>([]);
  const arrowRef = useRef<SVGSVGElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [inputGroup, setInputGroup] = useState<HTMLElement | null>(null);
  const [chipsElement, setChipsElement] = useState<HTMLElement | null>(null);
  const valuesByIndexRef = useRef<Map<number, string>>(new Map());
  const selectAllRef = useRef<{ index: number; toggle: () => void } | null>(null);
  const registerItem = useCallback((index: number) => {
    if (index >= 0 && highlightFirstRef.current) {
      highlightFirstRef.current = false;
      setActiveIndex(index);
    }
  }, []);
  const [options, setOptions] = useState<ReadonlyMap<string, boolean>>(new Map());
  const enabledValues = useMemo(
    () => [...options].flatMap(([value, optionDisabled]) => (optionDisabled ? [] : [value])),
    [options],
  );
  const registerOption = useCallback((value: string, optionDisabled: boolean) => {
    setOptions(prev => new Map(prev).set(value, optionDisabled));
    return () =>
      setOptions(prev => {
        const next = new Map(prev);
        next.delete(value);
        return next;
      });
  }, []);
  const registerSelectAll = useCallback((index: number, toggle: () => void) => {
    const entry = { index, toggle };
    selectAllRef.current = entry;
    return () => {
      if (selectAllRef.current === entry) {
        selectAllRef.current = null;
      }
    };
  }, []);
  const registerSelectedIndex = useCallback(
    (index: number, value: string, label: string, selected: boolean) => {
      labelsByValueRef.current.set(value, label);
      if (!selected || multiple) {
        return undefined;
      }
      setSelectedIndex(index);
      return () => setSelectedIndex(current => (current === index ? null : current));
    },
    [multiple],
  );

  const previousOpenRef = useRef(open);
  useEffect(() => {
    if (open && !previousOpenRef.current && selectedIndex != null) {
      setActiveIndex(selectedIndex);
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
    enabled: !disabled,
    escapeKey: !inlineMode,
    outsidePress(event) {
      if (inlineMode) {
        return false;
      }
      const target = event.target;
      return !(
        target instanceof Node &&
        (triggerRef.current?.contains(target) || inputGroup?.contains(target) || chipsElement?.contains(target))
      );
    },
    bubbles: {
      escapeKey: inlineMode,
      outsidePress: inlineMode,
    },
  });
  const role = useRole(floatingContext, { role: 'listbox' });
  const listNav = useListNavigation(floatingContext, {
    enabled: !disabled,
    listRef: elementsRef,
    activeIndex,
    selectedIndex,
    onNavigate: setActiveIndex,
    virtual: true,
    loop: true,
    scrollItemIntoView: true,
    disabledIndices: isUnmountedIndex,
  });

  const click = useClick(floatingContext, {
    enabled: Boolean(props.openOnInputClick) && !props.inline && !disabled,
    toggle: false,
  });
  const { getReferenceProps, getFloatingProps, getItemProps } = useInteractions([dismiss, role, listNav, click]);
  const referenceProps = getReferenceProps();
  const popupId = typeof referenceProps['aria-controls'] === 'string' ? referenceProps['aria-controls'] : undefined;

  const focusInput = useCallback(() => {
    const input = refs.domReference.current;
    if (input instanceof HTMLElement) {
      input.focus();
    }
  }, [refs.domReference]);

  const handleSelect = useCallback(
    (value: string, index: number, label: string) => {
      labelsByValueRef.current.set(value, label);
      if (multiple) {
        setSelectedValues(
          selectedValues.includes(value) ? selectedValues.filter(item => item !== value) : [...selectedValues, value],
        );
        if (inputValue !== '') {
          setQueryChanged(false);
          setInputValue('');
          if (!props.inline) {
            setActiveIndex(null);
            setOpen(false);
          }
        }
        return;
      }
      setSelectedValues([value]);
      setSelectedIndex(index);
      setInputValue(props.inline ? '' : label);
      setActiveIndex(null);
      setOpen(false);
    },
    [multiple, selectedValues, inputValue, props.inline, setSelectedValues, setInputValue, setOpen],
  );

  const toggleAll = useCallback(() => {
    if (!multiple || enabledValues.length === 0) {
      return;
    }
    const isSelected = (value: string) => selectedValues.includes(value);
    setSelectedValues(
      enabledValues.every(isSelected)
        ? selectedValues.filter(value => !enabledValues.includes(value))
        : [...selectedValues, ...enabledValues.filter(value => !isSelected(value))],
    );
  }, [multiple, enabledValues, selectedValues, setSelectedValues]);

  const removeValue = useCallback(
    (value: string) => setSelectedValues(selectedValues.filter(item => item !== value)),
    [selectedValues, setSelectedValues],
  );

  const chips = useChipList({
    values: selectedValues,
    remove: removeValue,
    getInput: () => {
      const input = refs.domReference.current;
      return input instanceof HTMLElement ? input : null;
    },
    disabled,
    onVerticalKey: () => setOpen(true),
  });

  const handleInputChange = useCallback(
    (value: string) => {
      setQueryChanged(true);
      setInputValue(value);
      if (value === '' && !props.inline && !multiple) {
        setSelectedValues(EMPTY);
        setSelectedIndex(null);
      }
      setOpenState(true);
      const first = elementsRef.current.findIndex(
        (element, index) => element != null && index !== selectAllRef.current?.index,
      );
      if (first !== -1) {
        setActiveIndex(first);
      } else {
        highlightFirstRef.current = true;
        setActiveIndex(null);
      }
    },
    [multiple, props.inline, setInputValue, setOpenState, setSelectedValues],
  );

  const clear = useCallback(() => {
    setQueryChanged(false);
    setInputValue('');
    setSelectedValues(EMPTY);
    setSelectedIndex(null);
    setActiveIndex(null);
    focusInput();
  }, [focusInput, setInputValue, setSelectedValues]);

  const contextValue = useMemo<ComboboxContextValue>(
    () => ({
      open,
      clear,
      inputValue,
      filteredItems,
      multiple,
      inline: Boolean(props.inline),
      disabled,
      selectedValues,
      setSelectedValues,
      enabledValues,
      toggleAll,
      maxSelected,
      openOnInputClick: Boolean(props.openOnInputClick),
      setChipsElement,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getReferenceProps,
      getFloatingProps,
      activeIndex,
      selectedIndex,
      elementsRef,
      labelsRef,
      popupRef,
      triggerRef,
      inputGroup,
      setInputGroup,
      arrowRef,
      valuesByIndexRef,
      selectAllRef,
      setInlineMode,
      handleSelect,
      handleInputChange,
      setOpen,
      focusInput,
      popupId,
      mounted,
      transitionProps,
    }),
    [
      open,
      clear,
      inputValue,
      filteredItems,
      multiple,
      props.inline,
      disabled,
      selectedValues,
      setSelectedValues,
      enabledValues,
      toggleAll,
      maxSelected,
      props.openOnInputClick,
      setChipsElement,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getReferenceProps,
      getFloatingProps,
      activeIndex,
      selectedIndex,
      inputGroup,
      setInputGroup,
      handleSelect,
      handleInputChange,
      setOpen,
      focusInput,
      popupId,
      mounted,
      transitionProps,
    ],
  );

  const itemsContextValue = useMemo<ComboboxItemsContextValue>(
    () => ({
      getItemProps,
      handleSelect,
      refs,
      valuesByIndexRef,
      registerSelectedIndex,
      registerItem,
      registerOption,
      registerSelectAll,
    }),
    [getItemProps, handleSelect, refs, registerSelectedIndex, registerItem, registerOption, registerSelectAll],
  );

  const highlightContextValue = useMemo<ComboboxHighlightContextValue>(
    () => ({ activeIndex, selectedValues, maxReached }),
    [activeIndex, selectedValues, maxReached],
  );

  return (
    <FloatingNode id={nodeId}>
      <ComboboxContext.Provider value={contextValue}>
        <ChipListProvider value={chips}>
          <ComboboxItemsContext.Provider value={itemsContextValue}>
            <ComboboxHighlightContext.Provider value={highlightContextValue}>
              {children}
            </ComboboxHighlightContext.Provider>
          </ComboboxItemsContext.Provider>
        </ChipListProvider>
      </ComboboxContext.Provider>
    </FloatingNode>
  );
}

export function ComboboxRoot<Item>(props: ComboboxProps<Item>) {
  const parentId = useFloatingParentNodeId();

  if (parentId === null) {
    return (
      <FloatingTree>
        <ComboboxInner {...props} />
      </FloatingTree>
    );
  }

  return <ComboboxInner {...props} />;
}
