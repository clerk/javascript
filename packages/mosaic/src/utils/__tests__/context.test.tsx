import { render, renderHook, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Provider, useRequiredContext } from '../context';

const NumberContext = React.createContext<number | null>(null);
const LabelContext = React.createContext<string | null>(null);

describe('useRequiredContext', () => {
  it('returns the provided value, even when it is falsy', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <NumberContext.Provider value={0}>{children}</NumberContext.Provider>
    );
    const { result } = renderHook(() => useRequiredContext(NumberContext, 'Number.Root'), { wrapper });
    expect(result.current).toBe(0);
  });

  it('throws an error naming the root when rendered outside it', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useRequiredContext(NumberContext, 'Number.Root'))).toThrow(
      'Must be rendered inside <Number.Root>.',
    );
  });
});

describe('Provider', () => {
  function Read() {
    return (
      <span>
        {React.useContext(NumberContext)} {React.useContext(LabelContext)}
      </span>
    );
  }

  it('provides every value to its children', () => {
    render(
      <Provider
        values={[
          [NumberContext, 1],
          [LabelContext, 'one'],
        ]}
      >
        <Read />
      </Provider>,
    );
    expect(screen.getByText('1 one')).toBeTruthy();
  });
});
