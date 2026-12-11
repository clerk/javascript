import { createContext } from 'react';

export interface AccordionContextValue {
  value: string[];
  toggle: (itemValue: string) => void;
  disabled: boolean;
  accordionId: string;
}

export const AccordionContext = createContext<AccordionContextValue | null>(null);

export interface AccordionItemContextValue {
  itemValue: string;
  open: boolean;
  disabled: boolean;
  triggerId: string;
  panelId: string;
}

export const AccordionItemContext = createContext<AccordionItemContextValue | null>(null);
