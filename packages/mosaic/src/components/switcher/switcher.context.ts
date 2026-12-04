import React from 'react';

/** Which component the parts belong to. It prefixes every part's `.cl-*` class, such as `cl-user-button-item`. */
export type SwitcherSurface = 'switcher' | 'user-button' | 'organization-switcher';

export const SwitcherSurfaceContext = React.createContext<SwitcherSurface>('switcher');

export const SwitcherSurfaceProvider = SwitcherSurfaceContext.Provider;

export function useSlot(): (part: string) => string {
  const surface = React.useContext(SwitcherSurfaceContext);
  return part => `${surface}-${part}`;
}

/** Whether a part renders inside a `Switcher.Root`. Outside one, `Switcher.Trigger` renders a plain button. */
export const SwitcherRootContext = React.createContext(false);

export const SwitcherRootProvider = SwitcherRootContext.Provider;
