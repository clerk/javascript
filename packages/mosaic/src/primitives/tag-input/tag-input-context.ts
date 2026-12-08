'use client';

import { createContext, useContext } from 'react';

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
  registerInput: (element: HTMLInputElement | null) => void;
  onTagExited: (value: string) => void;
}

export const TagInputContext = createContext<TagInputContextValue | null>(null);

export function useTagInputContext(): TagInputContextValue {
  const ctx = useContext(TagInputContext);
  if (!ctx) {
    throw new Error('TagInput compound components must be used within <TagInput.Root>');
  }
  return ctx;
}

export function useTagInput(): Pick<TagInputContextValue, 'value' | 'tags' | 'disabled' | 'add' | 'remove'> {
  const { value, tags, disabled, add, remove } = useTagInputContext();
  return { value, tags, disabled, add, remove };
}
