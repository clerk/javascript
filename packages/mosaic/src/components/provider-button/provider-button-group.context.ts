'use client';

import React from 'react';

import type { ProviderButtonGroupProps } from './provider-button-group';

export const ProviderButtonGroupContext = React.createContext<Partial<ProviderButtonGroupProps> | null>(null);
