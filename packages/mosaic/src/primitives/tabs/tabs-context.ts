import { createContext } from 'react';

export type TabsDirection = 'forward' | 'backward';

export interface TabsContextValue {
  value: string;
  setValue: (value: string) => void;
  orientation: 'horizontal' | 'vertical';
  activationMode: 'automatic' | 'manual';
  tabsId: string;
  registerTab: (value: string, element: HTMLElement | null) => void;
  direction: TabsDirection;
}

export const TabsContext = createContext<TabsContextValue | null>(null);
