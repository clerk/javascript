'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { CollapsibleContext } from './collapsible-context';
import { useRequiredContext } from '../../utils/context';

export type CollapsibleTriggerProps = ComponentProps<'button'>;

export const CollapsibleTrigger = React.forwardRef<HTMLButtonElement, CollapsibleTriggerProps>(
  function CollapsibleTrigger(props, ref) {
    const { render, ...otherProps } = props;
    const { open, setOpen, disabled, triggerId, panelId } = useRequiredContext(CollapsibleContext, 'Collapsible.Root');

    const state = { open, disabled };

    const defaultProps = {
      id: triggerId,
      type: 'button' as const,
      'aria-expanded': open,
      'aria-controls': panelId,
      'aria-disabled': disabled || undefined,
      onClick: () => {
        if (!disabled) {
          setOpen(!open);
        }
      },
    } satisfies DefaultProps<'button'>;

    const merged = mergeProps<'button'>(defaultProps, otherProps);
    // The wired id is owned by the primitive: a consumer-supplied id must not
    // override it, or the trigger/panel aria pairing would silently break.
    merged.id = triggerId;

    return useRender({
      defaultTagName: 'button',
      ref,
      render,
      state,
      stateAttributesMapping: {
        open: (v: boolean): Record<string, string> | null => (v ? { 'data-open': '' } : { 'data-closed': '' }),
        disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
      },
      props: merged,
    });
  },
);
