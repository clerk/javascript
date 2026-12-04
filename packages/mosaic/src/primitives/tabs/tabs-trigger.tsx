'use client';

import React, { useCallback } from 'react';

import { type ComponentProps, mergeProps, useRender } from '../utils';
import { TabsContext } from './tabs-context';
import { useRequiredContext } from '../../utils/context';

export interface TabsTriggerProps extends ComponentProps<'button'> {
  value: string;
  disabled?: boolean;
}

export const TabsTrigger = React.forwardRef<HTMLButtonElement, TabsTriggerProps>(function TabsTrigger(props, ref) {
  const { render, value: tabValue, disabled, ...otherProps } = props;
  const { value: selectedValue, setValue, tabsId, registerTab } = useRequiredContext(TabsContext, 'Tabs.Root');

  const isSelected = selectedValue === tabValue;
  const tabId = `${tabsId}-tab-${tabValue}`;
  const panelId = `${tabsId}-panel-${tabValue}`;

  const register = useCallback(
    (element: HTMLButtonElement | null) => registerTab(tabValue, element),
    [registerTab, tabValue],
  );

  const state = {
    selected: isSelected,
    disabled: !!disabled,
  };

  const defaultProps = {
    id: tabId,
    role: 'tab' as const,
    type: 'button' as const,
    'aria-selected': isSelected,
    'aria-controls': panelId,
    'aria-disabled': disabled || undefined,
    onClick: () => {
      if (!disabled) {
        setValue(tabValue);
      }
    },
  };

  const merged = mergeProps<'button'>(defaultProps, otherProps);
  // The wired id is owned by the primitive: a consumer-supplied id must not
  // override it, or the tab/panel aria pairing would silently break.
  merged.id = tabId;

  return useRender({
    defaultTagName: 'button',
    render,
    ref: [register, ref],
    state,
    stateAttributesMapping: {
      selected: (v: boolean) => (v ? { 'data-selected': '' } : null),
      disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
    },
    props: merged,
  });
});
