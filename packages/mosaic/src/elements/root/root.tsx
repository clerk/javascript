'use client';

import { ClerkContextProvider } from '@clerk/shared/react';
import type { Clerk } from '@clerk/shared/types';
import type { ComponentProps, ComponentType, ReactElement, ReactNode } from 'react';
import { createElement, lazy, Suspense, useCallback, useSyncExternalStore } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import type { MosaicProviderProps } from '../../mosaic-provider';
import { MosaicProvider } from '../../mosaic-provider';
import type { MountedProfile } from '../ui-provider/mounted-profile';
import { toProfile } from '../ui-provider/mounted-profile';
import { HostNode } from './host-node';

export type { SwitcherMenuItemId, SwitcherMode, SwitcherTriggerBadge } from '../../features/switcher/switcher.types';
export type { MountedProfile, MountedProfilePage } from '../ui-provider/mounted-profile';
export type { MountedSwitcherMenuItem } from '../switcher/mounted-switcher';
export type { SwitcherTriggerVariant } from '../../components/switcher/switcher-trigger';
export type { MosaicExperimental } from '../../hooks/use-mosaic-experimental';
export type { MosaicLocalization } from '../../localization/catalog';
export type { TextDirection } from '../../primitives/direction-provider/direction-provider';
export type { RoutingOptions } from '../../routing/router-adapter';

const loaders = {
  Switcher: lazy(() => import('../switcher/mounted-switcher').then(m => ({ default: m.MountedSwitcher }))),
};

/** The components a root mounts, by name, with the props each takes. */
export type MountableComponents = {
  [Name in keyof typeof loaders]: NonNullable<ComponentProps<(typeof loaders)[Name]>>;
};

const components: { [Name in keyof MountableComponents]: ComponentType<MountableComponents[Name]> } = loaders;

/** `UIProvider`'s props, less the ones only React can fill, with profile pages the host renders. */
export interface UIProviderOptions extends Omit<MosaicProviderProps, 'children' | 'icons' | 'profile'> {
  profile?: MountedProfile;
}

export interface UIRootOptions extends UIProviderOptions {
  clerk: Clerk;
}

export interface MountHandle<Props> {
  /** Renders the component with these props in place of the last ones. */
  update: (props: Props) => void;
  /** Removes the component. Its node is empty when this returns. */
  unmount: () => void;
}

export interface UIRoot {
  /** Renders a component into `node`, inside the root's one Clerk and Mosaic provider tree. */
  mount: <Name extends keyof MountableComponents>(
    node: Element,
    name: Name,
    props: MountableComponents[Name],
  ) => MountHandle<MountableComponents[Name]>;
  /** Renders every mount with these provider options in place of the last ones. */
  update: (options: UIProviderOptions) => void;
  /** Removes every mounted component and the root itself. */
  destroy: () => void;
}

/**
 * Renders Mosaic components into DOM nodes for SDKs whose host framework is not React. Every mount
 * is a portal from one React root, so they share one Clerk context, modal host and toast host.
 *
 * @example
 * ```ts
 * const ui = createUIRoot({ clerk });
 * const switcher = ui.mount(element, 'Switcher', { mode: 'user' });
 * switcher.update({ mode: 'organization' });
 * switcher.unmount();
 * ```
 */
export function createUIRoot({ clerk, ...options }: UIRootOptions): UIRoot {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const store = createMountStore();
  const root = createRoot(container);
  let nextKey = 0;

  const render = ({ profile, ...providerProps }: UIProviderOptions) =>
    root.render(
      <Host
        clerk={clerk}
        store={store}
        providerProps={{ ...providerProps, profile: profile && toProfile(profile) }}
      />,
    );
  render(options);

  return {
    mount(node, name, props) {
      const key = String(nextKey++);
      const render = (nextProps: MountableComponents[typeof name]) =>
        store.set({
          key,
          node,
          element: createElement<MountableComponents[typeof name]>(components[name], nextProps),
          fallback: nextProps.mountFallback && (
            <HostNode
              mount={nextProps.mountFallback}
              unmount={nextProps.unmountFallback}
            />
          ),
        });
      render(props);
      return {
        update: render,
        unmount: () => flushSync(() => store.remove(key)),
      };
    },
    update: render,
    destroy() {
      root.unmount();
      container.remove();
    },
  };
}

interface Mount {
  key: string;
  node: Element;
  element: ReactElement;
  fallback: ReactNode;
}

function Host({
  clerk,
  store,
  providerProps,
}: {
  clerk: Clerk;
  store: MountStore;
  providerProps: Omit<MosaicProviderProps, 'children'>;
}): ReactElement {
  const mounts = useSyncExternalStore(store.subscribe, store.get);
  const status = useSyncExternalStore(
    useCallback(
      (onChange: () => void) => {
        clerk.on('status', onChange);
        return () => clerk.off('status', onChange);
      },
      [clerk],
    ),
    () => clerk.status,
  );

  return (
    <ClerkContextProvider
      clerk={clerk}
      clerkStatus={status}
    >
      <MosaicProvider {...providerProps}>
        {mounts.map(({ key, node, element, fallback }) =>
          createPortal(<Suspense fallback={fallback}>{element}</Suspense>, node, key),
        )}
      </MosaicProvider>
    </ClerkContextProvider>
  );
}

type MountStore = ReturnType<typeof createMountStore>;

function createMountStore() {
  let mounts: readonly Mount[] = [];
  const listeners = new Set<() => void>();
  const write = (next: readonly Mount[]) => {
    mounts = next;
    listeners.forEach(listener => listener());
  };

  return {
    get: () => mounts,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set: (mount: Mount) => {
      const index = mounts.findIndex(other => other.key === mount.key);
      write(index === -1 ? [...mounts, mount] : mounts.map(other => (other.key === mount.key ? mount : other)));
    },
    remove: (key: string) => write(mounts.filter(mount => mount.key !== key)),
  };
}
