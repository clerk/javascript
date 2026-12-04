import { createContext } from 'react';

export type SegmentedControlDirection = 'forward' | 'backward';

export interface SegmentedControlContextValue {
  value: unknown;
  select: (value: unknown) => void;
  disabled: boolean;
  direction: SegmentedControlDirection;
}

export const SegmentedControlContext = createContext<SegmentedControlContextValue | null>(null);
