import React from 'react';

export type ProfileNavLayout = 'column' | 'select' | 'sheet';

export type ProfileDismiss = 'back' | 'corner' | 'none';

export interface ProfileContextValue {
  titleId: string;
  renderBranding: boolean;
  compact: boolean;
  navLayout: ProfileNavLayout;
  navOpen: boolean;
  openNav: () => void;
  closeNav: () => void;
  value: string;
  selectPage: (value: string) => void;
  navItems: React.ReactNode;
  setNavItems: (items: React.ReactNode) => void;
  pageTitleId: string;
  pageTitleRef: React.MutableRefObject<HTMLHeadingElement | null>;
  navTriggerRef: React.MutableRefObject<HTMLButtonElement | null>;
  inline: boolean;
  dismiss: ProfileDismiss;
}

export const ProfileContext = React.createContext<ProfileContextValue | null>(null);

export const ProfileContentContext = React.createContext<HTMLDivElement | null | undefined>(undefined);

export interface ContentPanelContextValue {
  active: boolean;
  renderTitle: (title: React.ReactNode, claim: boolean) => React.ReactNode;
}

export const ContentPanelContext = React.createContext<ContentPanelContextValue | null>(null);

export interface SubPagesContextValue {
  label: string;
  subPage: string | null;
  onSubPageChange: (subPage: string | null) => void;
}

export const SubPagesContext = React.createContext<SubPagesContextValue | null>(null);
