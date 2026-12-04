'use client';

import React from 'react';

import type { FilterCondition, FilterField, FilterOperator, FilterValue } from './filter.state';
import { isConditionComplete } from './filter.state';

export interface FilterUpdateOptions {
  commit?: boolean;
}

export interface FilterContextValue {
  fields: readonly FilterField[];
  getField: (id: string) => FilterField | undefined;
  value: FilterCondition[];
  items: FilterCondition[];
  disabled: boolean;
  editing: string | null;
  setEditing: (id: string | null) => void;
  isDraft: (id: string) => boolean;
  add: (fieldId: string, patch?: Partial<Pick<FilterCondition, 'operator' | 'value'>>) => string | null;
  update: (
    id: string,
    patch: Partial<Pick<FilterCondition, 'operator' | 'value'>>,
    options?: FilterUpdateOptions,
  ) => FilterCondition | null;
  finish: (id: string) => void;
  cancel: (id: string) => void;
  remove: (id: string) => void;
  clear: () => void;
  registerRemove: (id: string) => (element: HTMLButtonElement | null) => void;
  addTriggerRef: React.RefObject<HTMLButtonElement | null>;
}

export const FilterContext = React.createContext<FilterContextValue | null>(null);

export function useFilterContext(part: string): FilterContextValue {
  const context = React.useContext(FilterContext);
  if (!context) {
    throw new Error(`<${part}> must be rendered inside <Filter.Root>.`);
  }
  return context;
}

export interface FilterChipContextValue {
  condition: FilterCondition;
  field: FilterField;
}

export const FilterChipContext = React.createContext<FilterChipContextValue | null>(null);

export function useFilterChipContext(part: string): FilterChipContextValue {
  const context = React.useContext(FilterChipContext);
  if (!context) {
    throw new Error(`<${part}> must be rendered inside <Filter.Chip>.`);
  }
  return context;
}

export interface UseFilterResult {
  fields: readonly FilterField[];
  value: FilterCondition[];
  disabled: boolean;
  add: (fieldId: string) => string | null;
  remove: (id: string) => void;
  clear: () => void;
}
export function useFilter(): UseFilterResult {
  const { fields, value, disabled, add, remove, clear } = useFilterContext('Filter.useFilter');
  return { fields, value, disabled, add, remove, clear };
}

export interface UseFilterChipResult {
  condition: FilterCondition;
  field: FilterField;
  isDraft: boolean;
  isEditing: boolean;
  setEditing: (editing: boolean) => void;
  setOperator: (operator: FilterOperator) => void;
  setValue: (value: FilterValue, options?: FilterUpdateOptions) => void;
  finish: () => void;
  cancel: () => void;
  remove: () => void;
}
export function useFilterChip(): UseFilterChipResult {
  const { condition, field } = useFilterChipContext('Filter.useFilterChip');
  const context = useFilterContext('Filter.useFilterChip');
  const { id } = condition;
  return {
    condition,
    field,
    isDraft: context.isDraft(id),
    isEditing: context.editing === id,
    setEditing: editing => context.setEditing(editing ? id : null),
    setOperator: operator => {
      const next = context.update(id, { operator }, { commit: true });
      if (next && !isConditionComplete(field, next)) {
        context.setEditing(id);
      }
    },
    setValue: (value, options) => context.update(id, { value }, options),
    finish: () => {
      context.finish(id);
      context.setEditing(null);
    },
    cancel: () => {
      context.cancel(id);
      context.setEditing(null);
    },
    remove: () => context.remove(id),
  };
}
