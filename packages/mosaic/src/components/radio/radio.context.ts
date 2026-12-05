'use client';

import React from 'react';

import type { RadioItemProps } from './radio';

type RadioDefaults = Pick<RadioItemProps, 'checked' | 'disabled' | 'readOnly' | 'size'>;

export const RadioContext = React.createContext<RadioDefaults | null>(null);
