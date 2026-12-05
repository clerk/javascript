import { createContext, type RefObject } from 'react';

export type FlowDirection = -1 | 1;

export interface FlowContextValue {
  value: string;
  direction: FlowDirection;
  rootRef: RefObject<HTMLDivElement | null>;
  registerActiveStep: (element: HTMLElement) => void;
  unregisterActiveStep: (element: HTMLElement) => void;
}

export const FlowContext = createContext<FlowContextValue | null>(null);
