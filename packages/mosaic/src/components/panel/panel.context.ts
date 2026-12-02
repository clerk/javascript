import React from 'react';

import type { XStyle } from '../../props';

export interface PanelHostPart {
  theme: Record<string, string>;
  style: XStyle;
}

export interface PanelTitleOptions {
  claim: boolean;
  plain: boolean;
  ref: React.Ref<HTMLElement> | undefined;
}

export interface PanelHostValue {
  active: boolean;
  renderTitle: (title: React.ReactNode, options: PanelTitleOptions) => React.ReactNode;
  body: PanelHostPart;
  bodyContent: PanelHostPart;
  footer: PanelHostPart;
  footerContent: PanelHostPart;
  steps: XStyle;
  step: XStyle;
}

export const PanelHostContext = React.createContext<PanelHostValue | null>(null);
