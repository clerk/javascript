'use client';

import React from 'react';

import type { CheckboxProps } from './checkbox';

export const CheckboxContext = React.createContext<Partial<CheckboxProps> | null>(null);
