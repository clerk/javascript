'use client';

import React from 'react';

import type { DialogContextValue } from '../dialog/dialog';
import type { CardActionsLayout, CardAlign, CardDensity, CardElevation, CardProps, CardSize } from './card';

export const CardContext = React.createContext<Partial<CardProps> | null>(null);

// The enclosing card and the dialog it was rendered in. Context crosses portals, so a card in a
// dialog opened from inside another card is still the dialog's outermost one.
interface InternalCardContextValue {
  elevation: CardElevation;
  align: CardAlign;
  density: CardDensity;
  size: CardSize;
  actionsLayout: CardActionsLayout;
  dialog: DialogContextValue | null;
  hasCloseButton: boolean;
  fixedHeight: boolean;
}

export const InternalCardContext = React.createContext<InternalCardContextValue | null>(null);
