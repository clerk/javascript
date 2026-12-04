'use client';

import React from 'react';

export type InputGroupSize = 'sm' | 'md' | 'lg';

interface InputGroupContextValue {
  disabled: boolean;
  invalid: boolean;
  inputRef: (node: HTMLInputElement | null) => void;
  size: InputGroupSize;
}

export const InputGroupContext = React.createContext<InputGroupContextValue | null>(null);
