'use client';

import React from 'react';

import type { InputGroupRootProps } from './input-group';

export type InputGroupSize = 'sm' | 'md' | 'lg';

interface InternalInputGroupContextValue {
  disabled: boolean;
  invalid: boolean;
  inputRef: (node: HTMLInputElement | null) => void;
  size: InputGroupSize;
}

export const InternalInputGroupContext = React.createContext<InternalInputGroupContextValue | null>(null);

export const InputGroupContext = React.createContext<Partial<InputGroupRootProps> | null>(null);
