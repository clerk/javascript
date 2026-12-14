'use client';

import React from 'react';

import type { RadioItemProps } from './radio';

export const RadioContext = React.createContext<Partial<RadioItemProps> | null>(null);
