import type {
  ExtendedRefs,
  FloatingContext,
  Placement,
  ReferenceType,
  UseInteractionsReturn,
} from '@floating-ui/react';
import { createContext, type CSSProperties } from 'react';

import type { TransitionProps } from '../hooks/use-transition';

export interface ComboboxContextValue {
  open: boolean;
  clear: () => void;
  inputValue: string;
  filteredItems: readonly unknown[];
  selectedValue: string | null;
  floatingContext: FloatingContext;
  refs: ExtendedRefs<ReferenceType>;
  floatingStyles: CSSProperties;
  placement: Placement;
  getReferenceProps: UseInteractionsReturn['getReferenceProps'];
  getFloatingProps: UseInteractionsReturn['getFloatingProps'];
  activeIndex: number | null;
  activeId: string | undefined;
  selectedIndex: number | null;
  elementsRef: React.MutableRefObject<Array<HTMLElement | null>>;
  labelsRef: React.MutableRefObject<Array<string | null>>;
  popupRef: React.RefObject<HTMLDivElement | null>;
  triggerRef: React.MutableRefObject<HTMLButtonElement | null>;
  inputGroup: HTMLElement | null;
  setInputGroup: (element: HTMLElement | null) => void;
  arrowRef: React.MutableRefObject<SVGSVGElement | null>;
  valuesByIndexRef: React.MutableRefObject<Map<number, string>>;
  setInlineMode: React.Dispatch<React.SetStateAction<boolean>>;
  handleSelect: (value: string, index: number, label: string) => void;
  handleInputChange: (value: string) => void;
  setOpen: (open: boolean) => void;
  focusInput: () => void;
  popupId: string | undefined;
  mounted: boolean;
  transitionProps: TransitionProps;
}

export const ComboboxContext = createContext<ComboboxContextValue | null>(null);

export interface ComboboxItemsContextValue {
  getItemProps: UseInteractionsReturn['getItemProps'];
  handleSelect: (value: string, index: number, label: string) => void;
  refs: ExtendedRefs<ReferenceType>;
  valuesByIndexRef: React.MutableRefObject<Map<number, string>>;
  registerSelectedIndex: (index: number, value: string, label: string, selected: boolean) => (() => void) | undefined;
  registerItem: (index: number) => void;
  setActiveId: (id: string | undefined) => void;
}

export interface ComboboxHighlightContextValue {
  activeIndex: number | null;
  selectedValue: string | null;
}
export const ComboboxHighlightContext = createContext<ComboboxHighlightContextValue | null>(null);

export const ComboboxItemsContext = createContext<ComboboxItemsContextValue | null>(null);
