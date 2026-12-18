import type { IconComponent } from '../../icons/glyph';

export type FilterOperator =
  | 'is'
  | 'isNot'
  | 'isAnyOf'
  | 'isNoneOf'
  | 'contains'
  | 'doesNotContain'
  | 'startsWith'
  | 'lessThan'
  | 'greaterThan'
  | 'between'
  | 'before'
  | 'after';

export type FilterValue = string | string[] | number[] | boolean;

export interface FilterCondition {
  id: string;
  field: string;
  operator: FilterOperator;
  value: FilterValue;
}

export interface FilterOption {
  value: string;
  label: string;
  icon?: IconComponent;
}

interface FilterFieldBase {
  id: string;
  label: string;
  icon?: IconComponent;
  operators?: FilterOperator[];
  allowMultiple?: boolean;
}

export interface FilterOptionField extends FilterFieldBase {
  type: 'option';
  options: FilterOption[];
}

export interface FilterTextField extends FilterFieldBase {
  type: 'text';
  placeholder?: string;
}

export interface FilterNumberField extends FilterFieldBase {
  type: 'number';
  min?: number;
  max?: number;
  step?: number;
}

export interface FilterDateField extends FilterFieldBase {
  type: 'date';
  min?: string;
  max?: string;
}

export interface FilterBooleanField extends FilterFieldBase {
  type: 'boolean';
}

export type FilterField =
  | FilterOptionField
  | FilterTextField
  | FilterNumberField
  | FilterDateField
  | FilterBooleanField;

export type FilterFieldType = FilterField['type'];

const TEXT_OPERATORS: readonly FilterOperator[] = ['contains', 'doesNotContain', 'is', 'isNot', 'startsWith'];

const OPERATORS: Record<FilterFieldType, readonly FilterOperator[]> = {
  option: ['is', 'isNot', 'isAnyOf', 'isNoneOf'],
  text: TEXT_OPERATORS,
  number: ['is', 'isNot', 'lessThan', 'greaterThan', 'between'],
  date: ['is', 'before', 'after', 'between'],
  boolean: ['is'],
};

const SINGLE_TO_PLURAL: Partial<Record<FilterOperator, FilterOperator>> = { is: 'isAnyOf', isNot: 'isNoneOf' };
const PLURAL_TO_SINGLE: Partial<Record<FilterOperator, FilterOperator>> = { isAnyOf: 'is', isNoneOf: 'isNot' };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function toStrings(value: FilterValue): string[] {
  if (Array.isArray(value)) {
    return value.map(String);
  }
  return typeof value === 'string' && value !== '' ? [value] : [];
}

export function toNumbers(value: FilterValue): number[] {
  return Array.isArray(value)
    ? value.map(item => (typeof item === 'string' && item.trim() === '' ? Number.NaN : Number(item)))
    : [];
}

function isIsoDay(input: string): boolean {
  if (!ISO_DATE.test(input)) {
    return false;
  }
  const date = new Date(`${input}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === input;
}

export type FilterConditionError = 'rangeUnderflow' | 'rangeOverflow' | 'stepMismatch';

function boundError<T extends number | string>(item: T, min: T | undefined, max: T | undefined) {
  if (min !== undefined && item < min) {
    return 'rangeUnderflow';
  }
  if (max !== undefined && item > max) {
    return 'rangeOverflow';
  }
  return null;
}

function offStep(item: number, step: number | undefined, base: number): boolean {
  if (step === undefined || step <= 0) {
    return false;
  }
  const steps = (item - base) / step;
  return Math.abs(steps - Math.round(steps)) > 1e-9;
}

export function valueError(field: FilterField, item: number | string): FilterConditionError | null {
  if (field.type === 'number' && typeof item === 'number') {
    return (
      boundError(item, field.min, field.max) ?? (offStep(item, field.step, field.min ?? 0) ? 'stepMismatch' : null)
    );
  }
  if (field.type === 'date' && typeof item === 'string') {
    return boundError(item, field.min, field.max);
  }
  return null;
}

export function conditionError(field: FilterField, condition: FilterCondition): FilterConditionError | null {
  const items =
    field.type === 'number' ? toNumbers(condition.value) : field.type === 'date' ? toStrings(condition.value) : [];
  for (const item of items) {
    const error = valueError(field, item);
    if (error) {
      return error;
    }
  }
  return null;
}

function allowed(field: FilterField): FilterOperator[] {
  const all = OPERATORS[field.type];
  const narrowed = field.operators ? all.filter(op => field.operators?.includes(op)) : [];
  return narrowed.length > 0 ? narrowed : [...all];
}

export function operatorsFor(field: FilterField, value?: FilterValue): FilterOperator[] {
  const ops = allowed(field);
  if (field.type !== 'option') {
    return ops;
  }
  const plural = value !== undefined && toStrings(value).length > 1;
  const polar = new Set<FilterOperator>();
  for (const op of ops) {
    const single = PLURAL_TO_SINGLE[op] ?? op;
    polar.add(plural ? (SINGLE_TO_PLURAL[single] ?? single) : single);
  }
  return [...polar];
}

export function defaultOperator(field: FilterField): FilterOperator {
  return operatorsFor(field)[0] ?? 'is';
}

export function emptyValue(field: FilterField): FilterValue {
  if (field.type === 'text') {
    return '';
  }
  return field.type === 'boolean' ? true : [];
}

export function arity(operator: FilterOperator): number {
  return operator === 'between' ? 2 : 1;
}

function pick(ops: FilterOperator[], wanted: FilterOperator): FilterOperator {
  return ops.includes(wanted) ? wanted : (ops[0] ?? wanted);
}

function normalizeOption(field: FilterOptionField, condition: FilterCondition) {
  const value = toStrings(condition.value);
  const single = PLURAL_TO_SINGLE[condition.operator] ?? condition.operator;
  const wanted = value.length > 1 ? (SINGLE_TO_PLURAL[single] ?? single) : single;
  return { operator: pick(operatorsFor(field, value), wanted), value };
}

function normalizeParts(field: FilterField, condition: FilterCondition): Pick<FilterCondition, 'operator' | 'value'> {
  const operator = pick(allowed(field), condition.operator);
  switch (field.type) {
    case 'option':
      return normalizeOption(field, condition);
    case 'text':
      return { operator, value: typeof condition.value === 'string' ? condition.value : '' };
    case 'number':
      return { operator, value: toNumbers(condition.value).slice(0, arity(operator)) };
    case 'date':
      return { operator, value: toStrings(condition.value).slice(0, arity(operator)) };
    case 'boolean':
      return { operator: 'is', value: typeof condition.value === 'boolean' ? condition.value : true };
  }
}

function sameValue(a: FilterValue, b: FilterValue): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => item === b[index]);
  }
  return a === b;
}

export function normalizeCondition(field: FilterField, condition: FilterCondition): FilterCondition {
  const { operator, value } = normalizeParts(field, condition);
  if (operator === condition.operator && sameValue(value, condition.value)) {
    return condition;
  }
  return { ...condition, operator, value };
}

export function isConditionComplete(field: FilterField, condition: FilterCondition): boolean {
  const { operator, value } = condition;
  switch (field.type) {
    case 'option':
      return toStrings(value).length > 0;
    case 'text':
      return typeof value === 'string' && value.trim().length > 0;
    case 'number': {
      const numbers = toNumbers(value);
      return numbers.length === arity(operator) && numbers.every(Number.isFinite) && !conditionError(field, condition);
    }
    case 'date': {
      const dates = toStrings(value);
      return dates.length === arity(operator) && dates.every(isIsoDay) && !conditionError(field, condition);
    }
    case 'boolean':
      return typeof value === 'boolean';
  }
}

function toDay(input: unknown): string | null {
  if (typeof input === 'string' && isIsoDay(input)) {
    return input;
  }
  if (input instanceof Date || typeof input === 'string' || typeof input === 'number') {
    const date = new Date(input);
    return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
  }
  return null;
}

function toText(input: unknown): string {
  if (typeof input === 'string') {
    return input;
  }
  return typeof input === 'number' || typeof input === 'boolean' ? String(input) : '';
}

type Compare<T> = (actual: T, a: T, b: T) => boolean;

const TEXT: Partial<Record<FilterOperator, Compare<string>>> = {
  contains: (hay, needle) => hay.includes(needle),
  doesNotContain: (hay, needle) => !hay.includes(needle),
  is: (hay, needle) => hay === needle,
  isNot: (hay, needle) => hay !== needle,
  startsWith: (hay, needle) => hay.startsWith(needle),
};

const ORDERED: Partial<Record<FilterOperator, Compare<number | string>>> = {
  is: (actual, a) => actual === a,
  isNot: (actual, a) => actual !== a,
  lessThan: (actual, a) => actual < a,
  greaterThan: (actual, a) => actual > a,
  before: (actual, a) => actual < a,
  after: (actual, a) => actual > a,
  between: (actual, a, b) => (a <= b ? actual >= a && actual <= b : actual >= b && actual <= a),
};

function matchesOption(condition: FilterCondition, actual: unknown): boolean {
  const picked = toStrings(condition.value);
  const have = (Array.isArray(actual) ? actual : [actual]).map(toText);
  const hit = have.some(item => picked.includes(item));
  return condition.operator === 'isNot' || condition.operator === 'isNoneOf' ? !hit : hit;
}

function matchesText(condition: FilterCondition, actual: unknown): boolean {
  const compare = TEXT[condition.operator];
  const needle = toText(condition.value).trim().toLocaleLowerCase();
  return compare ? compare(toText(actual).toLocaleLowerCase(), needle, needle) : true;
}

function matchesNumber(condition: FilterCondition, actual: unknown): boolean {
  const compare = ORDERED[condition.operator];
  const [a = 0, b = 0] = toNumbers(condition.value);
  const n = typeof actual === 'number' ? actual : Number.NaN;
  if (Number.isNaN(n)) {
    return condition.operator === 'isNot';
  }
  return compare ? compare(n, a, b) : true;
}

function matchesDate(condition: FilterCondition, actual: unknown): boolean {
  const compare = ORDERED[condition.operator];
  const [a = '', b = ''] = toStrings(condition.value);
  const day = toDay(actual);
  if (day === null) {
    return false;
  }
  return compare ? compare(day, a, b) : true;
}

function matchesOne(field: FilterField, condition: FilterCondition, actual: unknown): boolean {
  switch (field.type) {
    case 'option':
      return matchesOption(condition, actual);
    case 'text':
      return matchesText(condition, actual);
    case 'number':
      return matchesNumber(condition, actual);
    case 'date':
      return matchesDate(condition, actual);
    case 'boolean':
      return Boolean(actual) === condition.value;
  }
}

export interface FilterMatchOptions {
  fields: readonly FilterField[];
  getValue: (fieldId: string) => unknown;
}

export function matchesFilter(conditions: readonly FilterCondition[], { fields, getValue }: FilterMatchOptions) {
  return conditions.every(condition => {
    const field = fields.find(item => item.id === condition.field);
    if (!field || !isConditionComplete(field, condition)) {
      return true;
    }
    return matchesOne(field, condition, getValue(field.id));
  });
}
