import type {
  ExtendedRefs,
  FloatingContext,
  Placement,
  ReferenceType,
  UseInteractionsReturn,
} from '@floating-ui/react';
import { createContext, type CSSProperties } from 'react';

import type { TransitionProps } from '../hooks/use-transition';

export interface AutocompleteContextValue {
  open: boolean;
  inputValue: string;
  selectedValue: string | undefined;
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
  arrowRef: React.MutableRefObject<SVGSVGElement | null>;
  valuesByIndexRef: React.MutableRefObject<Map<number, string>>;
  setInlineMode: React.Dispatch<React.SetStateAction<boolean>>;
  handleSelect: (value: string, index: number, label: string) => void;
  handleInputChange: (value: string) => void;
  mounted: boolean;
  transitionProps: TransitionProps;
}

export const AutocompleteContext = createContext<AutocompleteContextValue | null>(null);

export interface AutocompleteHighlightContextValue {
  activeIndex: number | null;
  selectedValue: string | undefined;
}
export const AutocompleteHighlightContext = createContext<AutocompleteHighlightContextValue | null>(null);

export interface AutocompleteOptionsContextValue {
  getItemProps: UseInteractionsReturn['getItemProps'];
  handleSelect: (value: string, index: number, label: string) => void;
  refs: ExtendedRefs<ReferenceType>;
  valuesByIndexRef: React.MutableRefObject<Map<number, string>>;
  registerSelectedIndex: (index: number, selected: boolean) => void;
  registerItem: (index: number) => void;
  setActiveId: (id: string | undefined) => void;
}

export const AutocompleteOptionsContext = createContext<AutocompleteOptionsContextValue | null>(null);
