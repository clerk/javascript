'use client';

import { createContext } from 'react';

import type { CompositeKeyEvent } from '../hooks/use-composite';
import { useRequiredContext } from '../../utils/context';

export interface TagInputTag {
  value: string;
  present: boolean;
  invalid: boolean;
}

export type FocusAfterRemove = 'input' | 'previous' | 'next';

export interface TagInputContextValue {
  value: string[];
  tags: TagInputTag[];
  inputValue: string;
  setInputValue: (inputValue: string) => void;
  delimiters: string[];
  disabled: boolean;
  focusableWhenDisabled: boolean;
  add: (values: string[]) => void;
  remove: (value: string, focusAfter: FocusAfterRemove) => void;
  focusInput: () => void;
  focusTag: (value: string | undefined) => void;
  registerInput: (element: HTMLInputElement | null) => void;
  registerTag: (value: string, element: HTMLElement | null) => void;
  onTagExited: (value: string) => void;
  navigateFromTag: (event: CompositeKeyEvent) => void;
}

export const TagInputContext = createContext<TagInputContextValue | null>(null);

export function useTagInput(): Pick<TagInputContextValue, 'value' | 'tags' | 'disabled' | 'add' | 'remove'> {
  const { value, tags, disabled, add, remove } = useRequiredContext(TagInputContext, 'TagInput.Root');
  return { value, tags, disabled, add, remove };
}

export const TagContext = createContext<string | null>(null);
