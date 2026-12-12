'use client';

import type { ReactElement } from 'react';

import type { SwitcherProps } from '../../features/switcher/switcher';
import { Switcher } from '../../features/switcher/switcher';
import type { SwitcherMenuItem } from '../../features/switcher/switcher.types';
import { HostNode } from '../root/host-node';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A menu item whose icon the host renders into a DOM node, as clerk-js's `CustomMenuItem` does. */
export type MountedSwitcherMenuItem = DistributiveOmit<SwitcherMenuItem, 'icon'> & {
  mountIcon?: (el: HTMLDivElement) => void;
  unmountIcon?: (el: HTMLDivElement) => void;
};

export type MountedSwitcherProps = DistributiveOmit<SwitcherProps, 'customMenuItems' | 'fallback'> & {
  customMenuItems?: MountedSwitcherMenuItem[];
  mountFallback?: (el: HTMLDivElement) => void;
  unmountFallback?: (el: HTMLDivElement) => void;
};

export function MountedSwitcher({
  customMenuItems,
  mountFallback,
  unmountFallback,
  ...props
}: MountedSwitcherProps): ReactElement | null {
  return (
    <Switcher
      {...props}
      fallback={
        mountFallback && (
          <HostNode
            mount={mountFallback}
            unmount={unmountFallback}
          />
        )
      }
      customMenuItems={customMenuItems?.map(toMenuItem)}
    />
  );
}

function toMenuItem({ mountIcon, unmountIcon, ...item }: MountedSwitcherMenuItem): SwitcherMenuItem {
  if (!mountIcon) {
    return item;
  }
  return {
    ...item,
    icon: (
      <HostNode
        mount={mountIcon}
        unmount={unmountIcon}
      />
    ),
  };
}
