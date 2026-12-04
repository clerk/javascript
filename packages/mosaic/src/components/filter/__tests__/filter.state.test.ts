import { describe, expect, it } from 'vitest';

import type { FilterCondition, FilterField } from '../filter.state';
import { isConditionComplete, matchesFilter, normalizeCondition, operatorsFor } from '../filter.state';

const role: FilterField = {
  id: 'role',
  label: 'Role',
  type: 'option',
  options: [
    { value: 'admin', label: 'Admin' },
    { value: 'member', label: 'Member' },
  ],
};
const name: FilterField = { id: 'name', label: 'Name', type: 'text' };
const seats: FilterField = { id: 'seats', label: 'Seats', type: 'number' };
const joined: FilterField = { id: 'joined', label: 'Joined', type: 'date' };
const verified: FilterField = { id: 'verified', label: 'Verified', type: 'boolean' };
const fields = [role, name, seats, joined, verified];

function condition(field: string, operator: FilterCondition['operator'], value: FilterCondition['value']) {
  return { id: field, field, operator, value };
}

describe('operatorsFor', () => {
  it('offers the singular option operators for one value and the plural ones for several', () => {
    expect(operatorsFor(role, ['admin'])).toEqual(['is', 'isNot']);
    expect(operatorsFor(role, ['admin', 'member'])).toEqual(['isAnyOf', 'isNoneOf']);
  });

  it('keeps only the operators a field allows, and falls back to all when none match', () => {
    expect(operatorsFor({ ...name, operators: ['contains', 'is'] })).toEqual(['contains', 'is']);
    expect(operatorsFor({ ...name, operators: ['between'] })).toEqual([
      'contains',
      'doesNotContain',
      'is',
      'isNot',
      'startsWith',
    ]);
  });
});

describe('normalizeCondition', () => {
  it('turns an option operator plural or singular to match the value count', () => {
    expect(normalizeCondition(role, condition('role', 'is', ['admin', 'member'])).operator).toBe('isAnyOf');
    expect(normalizeCondition(role, condition('role', 'isNoneOf', ['admin'])).operator).toBe('isNot');
  });

  it('trims a range value when the operator takes one value', () => {
    expect(normalizeCondition(seats, condition('seats', 'lessThan', [1, 5])).value).toEqual([1]);
  });

  it('replaces an operator the field does not allow', () => {
    expect(normalizeCondition(joined, condition('joined', 'contains', [])).operator).toBe('is');
  });

  it('returns the same object when nothing changes', () => {
    const input = condition('name', 'contains', 'ada');
    expect(normalizeCondition(name, input)).toBe(input);
  });
});

describe('isConditionComplete', () => {
  it('needs a value of the right shape for each type', () => {
    expect(isConditionComplete(role, condition('role', 'is', []))).toBe(false);
    expect(isConditionComplete(name, condition('name', 'contains', '  '))).toBe(false);
    expect(isConditionComplete(seats, condition('seats', 'between', [1]))).toBe(false);
    expect(isConditionComplete(seats, condition('seats', 'between', [1, Number.NaN]))).toBe(false);
    expect(isConditionComplete(seats, condition('seats', 'between', [1, 4]))).toBe(true);
    expect(isConditionComplete(joined, condition('joined', 'before', ['2024-13']))).toBe(false);
    expect(isConditionComplete(joined, condition('joined', 'before', ['2024-03-01']))).toBe(true);
    expect(isConditionComplete(verified, condition('verified', 'is', false))).toBe(true);
  });
});

describe('matchesFilter', () => {
  const row: Record<string, unknown> = {
    role: 'admin',
    name: 'Ada Lovelace',
    seats: 4,
    joined: '2024-03-15T10:00:00.000Z',
    verified: true,
  };
  const matches = (conditions: FilterCondition[]) =>
    matchesFilter(conditions, { fields, getValue: field => row[field] });

  it('matches options, negated options and multi-valued rows', () => {
    expect(matches([condition('role', 'isAnyOf', ['admin', 'member'])])).toBe(true);
    expect(matches([condition('role', 'isNot', ['admin'])])).toBe(false);
    expect(matchesFilter([condition('role', 'is', ['member'])], { fields, getValue: () => ['admin', 'member'] })).toBe(
      true,
    );
  });

  it('matches text without case', () => {
    expect(matches([condition('name', 'contains', 'LOVE')])).toBe(true);
    expect(matches([condition('name', 'startsWith', 'love')])).toBe(false);
    expect(matches([condition('name', 'doesNotContain', 'grace')])).toBe(true);
  });

  it('matches numbers and ranges in either order', () => {
    expect(matches([condition('seats', 'greaterThan', [3])])).toBe(true);
    expect(matches([condition('seats', 'between', [10, 2])])).toBe(true);
    expect(matches([condition('seats', 'lessThan', [4])])).toBe(false);
  });

  it('compares dates by day', () => {
    expect(matches([condition('joined', 'is', ['2024-03-15'])])).toBe(true);
    expect(matches([condition('joined', 'after', ['2024-03-15'])])).toBe(false);
    expect(matches([condition('joined', 'between', ['2024-01-01', '2024-12-31'])])).toBe(true);
  });

  it('needs every condition and ignores incomplete ones', () => {
    expect(matches([condition('verified', 'is', true), condition('seats', 'lessThan', [2])])).toBe(false);
    expect(matches([condition('name', 'contains', ''), condition('unknown', 'is', ['x'])])).toBe(true);
  });
});
