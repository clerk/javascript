import { render, renderHook, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Provider, useContextProps, useRequiredContext } from './context';

const NumberContext = React.createContext<number | null>(null);
const LabelContext = React.createContext<string | null>(null);

interface SizeProps {
  size?: 'sm' | 'md';
  disabled?: boolean;
}

const SizeContext = React.createContext<Partial<SizeProps> | null>(null);

function readSizeProps(props: SizeProps, value: Partial<SizeProps> | null) {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <SizeContext.Provider value={value}>{children}</SizeContext.Provider>
  );
  return renderHook(() => useContextProps(props, SizeContext), { wrapper }).result.current;
}

describe('useContextProps', () => {
  it('fills props the component leaves unset from the context', () => {
    expect(readSizeProps({}, { size: 'sm', disabled: true })).toEqual({ size: 'sm', disabled: true });
  });

  it('keeps a prop set on the component over the context', () => {
    expect(readSizeProps({ size: 'md' }, { size: 'sm' })).toEqual({ size: 'md' });
  });

  it('fills a prop passed as undefined from the context', () => {
    expect(readSizeProps({ size: undefined }, { size: 'sm' })).toEqual({ size: 'sm' });
  });

  it('returns the props unchanged when the context is null', () => {
    expect(readSizeProps({ size: 'md' }, null)).toEqual({ size: 'md' });
  });
});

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
