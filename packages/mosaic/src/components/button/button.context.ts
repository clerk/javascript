'use client';

import type { StyleXStyles } from '@stylexjs/stylex';
import React from 'react';

import type { ButtonProps } from './button';

export const ButtonContext = React.createContext<Partial<ButtonProps> | null>(null);

export const InternalButtonContext = React.createContext<{
  styles?: StyleXStyles;
  sizeStyles?: StyleXStyles;
  iconStyles?: StyleXStyles;
} | null>(null);
