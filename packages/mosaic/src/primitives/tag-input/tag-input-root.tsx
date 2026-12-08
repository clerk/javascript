'use client';

import React, { type ReactNode, useCallback, useMemo, useRef } from 'react';

import { ChipListProvider } from '../chip/chip-context';
import { useChipList } from '../chip/use-chip-list';
import { useControllableState } from '../hooks/use-controllable-state';
import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import {
  type FocusAfterRemove,
  TagInputContext,
  type TagInputContextValue,
  type TagInputTag,
} from './tag-input-context';

const EMPTY: string[] = [];
const DEFAULT_DELIMITERS = [','];

export interface TagInputProps extends Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange'> {
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  inputValue?: string;
  defaultInputValue?: string;
  onInputValueChange?: (inputValue: string) => void;
  validate?: (value: string) => boolean;
  delimiters?: string[];
  name?: string;
  form?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  children: ReactNode;
}

export const TagInputRoot = React.forwardRef<HTMLDivElement, TagInputProps>(function TagInputRoot(props, forwardedRef) {
  const {
    render,
    value: valueProp,
    defaultValue = EMPTY,
    onValueChange,
    inputValue: inputValueProp,
    defaultInputValue = '',
    onInputValueChange,
    validate,
    delimiters = DEFAULT_DELIMITERS,
    name,
    form,
    disabled = false,
    focusableWhenDisabled = false,
    children,
    ...otherProps
  } = props;

  const [value, setValue] = useControllableState(valueProp, defaultValue, onValueChange);
  const [inputValue, setInputValue] = useControllableState(inputValueProp, defaultInputValue, onInputValueChange);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const registerInput = useCallback((element: HTMLInputElement | null) => {
    inputRef.current = element;
  }, []);

  const focusInput = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  const removeValue = (tagValue: string) => setValue(value.filter(item => item !== tagValue));

  const chips = useChipList({
    values: value,
    remove: removeValue,
    getInput: () => inputRef.current,
    disabled,
  });
  const { focusChip } = chips;

  const add = useCallback(
    (values: string[]) => {
      const next = [...value];
      for (const candidate of values) {
        const trimmed = candidate.trim();
        if (trimmed && !next.includes(trimmed)) {
          next.push(trimmed);
        }
      }
      if (next.length !== value.length) {
        setValue(next);
      }
    },
    [setValue, value],
  );

  const remove = useCallback(
    (tagValue: string, focusAfter: FocusAfterRemove) => {
      const index = value.indexOf(tagValue);
      if (index === -1) {
        return;
      }
      const previous = value[index - 1];
      const next = value[index + 1];
      const target = focusAfter === 'previous' ? (previous ?? next) : focusAfter === 'next' ? next : undefined;
      if (target === undefined) {
        focusInput();
      } else {
        focusChip(target);
      }
      setValue(value.filter(item => item !== tagValue));
    },
    [setValue, focusInput, focusChip, value],
  );

  const tags = useMemo<TagInputTag[]>(
    () =>
      value.map(item => ({
        value: item,
        invalid: validate ? !validate(item) : false,
      })),
    [value, validate],
  );

  const contextValue = useMemo<TagInputContextValue>(
    () => ({
      value,
      tags,
      inputValue,
      setInputValue,
      delimiters,
      disabled,
      focusableWhenDisabled,
      add,
      remove,
      registerInput,
    }),
    [value, tags, inputValue, setInputValue, delimiters, disabled, focusableWhenDisabled, add, remove, registerInput],
  );

  const state = { disabled, empty: value.length === 0 };

  const defaultProps = {
    onMouseDown: (event: React.MouseEvent<HTMLDivElement>) => {
      if (disabled || !(event.target instanceof Element) || event.target.closest('input, [data-value]')) {
        return;
      }
      event.preventDefault();
      focusInput();
    },
    children: (
      <>
        {children}
        {name
          ? value.map(item => (
              <input
                key={item}
                type='hidden'
                name={name}
                form={form}
                value={item}
                disabled={disabled}
              />
            ))
          : null}
      </>
    ),
  } satisfies DefaultProps<'div'>;

  return (
    <TagInputContext.Provider value={contextValue}>
      <ChipListProvider value={chips}>
        {useRender({
          defaultTagName: 'div',
          render,
          ref: forwardedRef,
          state,
          stateAttributesMapping: {
            disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
            empty: (v: boolean) => (v ? { 'data-empty': '' } : null),
          },
          props: mergeProps<'div'>(defaultProps, otherProps),
        })}
      </ChipListProvider>
    </TagInputContext.Provider>
  );
});
