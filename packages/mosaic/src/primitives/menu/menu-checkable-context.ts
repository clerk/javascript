import { createContext } from 'react';

export type MenuCheckableItemState = {
  checked: boolean;
  disabled: boolean;
};

export interface MenuRadioGroupContextValue {
  value: string | undefined;
  setValue: (value: string) => void;
  disabled: boolean;
}

export const MenuCheckboxItemContext = createContext<MenuCheckableItemState | null>(null);
export const MenuRadioItemContext = createContext<MenuCheckableItemState | null>(null);
export const MenuRadioGroupContext = createContext<MenuRadioGroupContextValue | null>(null);
