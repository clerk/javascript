'use client';

import React from 'react';

import type { CheckboxProps } from './checkbox';

type CheckboxDefaults = Pick<CheckboxProps, 'checked' | 'disabled' | 'readOnly' | 'size'>;

export const CheckboxContext = React.createContext<CheckboxDefaults | null>(null);
