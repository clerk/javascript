'use client';

import React from 'react';

import type { XStyle } from '../../props';
import type { AvatarProps } from './avatar';

export const AvatarContext = React.createContext<Partial<AvatarProps> | null>(null);

export const mediaAvatarDefaults = { size: 'fit' } as const;

export const InternalAvatarStylesContext = React.createContext<XStyle | null>(null);
