import { createContext } from 'react';

export interface CollapsibleContextValue {
  open: boolean;
  setOpen: (v: boolean) => void;
  disabled: boolean;
  triggerId: string;
  panelId: string;
}

export const CollapsibleContext = createContext<CollapsibleContextValue | null>(null);
