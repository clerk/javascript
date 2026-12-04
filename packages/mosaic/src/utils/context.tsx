import React from 'react';

import { keysOf } from '../primitives/utils/object';

export function useContextProps<T extends object>(props: T, context: React.Context<Partial<T> | null>): T {
  const ctx = React.useContext(context);
  if (!ctx) {
    return props;
  }
  const result: T = { ...props };
  for (const key of keysOf(ctx)) {
    const value = ctx[key];
    if (props[key] === undefined && value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

export function useRequiredContext<T>(context: React.Context<T | null>, root: string): T {
  const value = React.useContext(context);
  if (value === null) {
    throw new Error(`Must be rendered inside <${root}>.`);
  }
  return value;
}

type ProviderValues<T extends unknown[]> = { [K in keyof T]: readonly [React.Context<T[K]>, T[K]] };

export function Provider<T extends unknown[]>({
  values,
  children,
}: {
  values: readonly [...ProviderValues<T>];
  children: React.ReactNode;
}): React.ReactNode {
  let tree = children;
  for (const [Context, value] of values) {
    tree = <Context.Provider value={value}>{tree}</Context.Provider>;
  }
  return tree;
}
