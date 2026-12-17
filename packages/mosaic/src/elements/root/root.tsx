'use client';

import { ClerkContextProvider } from '@clerk/shared/react';
import type { Clerk } from '@clerk/shared/types';
import type { ComponentProps, ComponentType, ReactElement, ReactNode } from 'react';
import { createElement, lazy, useCallback, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import type { MosaicProviderProps } from '../../mosaic-provider';
import { MosaicProvider } from '../../mosaic-provider';
import type { ElementDefinition, HostContent, WithContent } from '../definition';
import { contentPaths, contentPathsOf, isHostContent, keysOf, mapPaths } from '../definition';
import { HostNode, MountInto } from './host-node';
import type { MountStore } from './mounts';
import { createMountStore, Mounts } from './mounts';

export type { SwitcherMenuItemId, SwitcherMode, SwitcherTriggerBadge } from '../../features/switcher/switcher.types';
export type { SwitcherTriggerVariant } from '../../components/switcher/switcher-trigger';
export type { MosaicExperimental } from '../../hooks/use-mosaic-experimental';
export type { MosaicLocalization } from '../../localization/catalog';
export type { TextDirection } from '../../primitives/direction-provider/direction-provider';
export type { RoutingOptions } from '../../routing/router-adapter';

const loaders = {
  Switcher: lazy(() => import('../../features/switcher/switcher').then(m => ({ default: m.Switcher }))),
  Profile: lazy(() => import('../../features/profile/profile').then(m => ({ default: m.Profile }))),
};

/** The components a root mounts, by name, with the props each takes. */
export type MountableComponents = {
  [Name in keyof typeof loaders]: NonNullable<ComponentProps<(typeof loaders)[Name]>>;
};

export type ComponentName = keyof MountableComponents;

const components: { [Name in ComponentName]: ComponentType<MountableComponents[Name]> } = loaders;

type ProviderOptions = Omit<MosaicProviderProps, 'children'>;

/** `UIProvider`'s props, with `Content` in place of React nodes. */
export type UIProviderOptions<Content = HostContent> = WithContent<ProviderOptions, Content>;

/** The name of every `UIProvider` option. */
export const uiProviderOptionNames = keysOf<ProviderOptions>({
  direction: true,
  icons: true,
  localization: true,
  experimental: true,
  profile: true,
  routing: true,
});

/** Where `UIProviderOptions` holds content the host renders. */
export const uiProviderContentPaths = contentPaths<ProviderOptions>()([
  'icons.*',
  'profile.userProfileProps.customPages.icon',
  'profile.userProfileProps.customPages.content',
  'profile.organizationProfileProps.customPages.icon',
  'profile.organizationProfileProps.customPages.content',
]);

export interface UIRootOptions extends UIProviderOptions {
  clerk: Clerk;
}

export interface MountHandle {
  /** Renders the component with these props in place of the last ones. */
  update: (props: Record<string, unknown>) => void;
  /** Removes the component. Its node is empty when this returns. */
  unmount: () => void;
}

/** Where an element renders its component. */
export interface MountTarget {
  /** Renders a definition's component into `node`, inside the root's one Clerk and Mosaic provider tree. */
  mount: <Name extends ComponentName>(
    node: Element,
    definition: ElementDefinition<Name>,
    props: Record<string, unknown>,
  ) => MountHandle;
}

export interface UIRoot extends MountTarget {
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
 * const switcher = ui.mount(element, switcherDefinition, { mode: 'user' });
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

  const mountInto =
    (target: MountStore): MountTarget['mount'] =>
    (node, { component, props: schema, toProps }, props) => {
      const key = String(nextKey++);
      const paths = contentPathsOf(schema);
      const render = (nextProps: Record<string, unknown>) => {
        target.set({
          key,
          node,
          element: createElement<MountableComponents[typeof component]>(
            components[component],
            toProps(fromHost(nextProps, paths)),
          ),
          fallback: toNode(nextProps['fallback']),
        });
      };
      render(props);
      return {
        update: render,
        unmount: () => flushSync(() => target.remove(key)),
      };
    };

  const render = (providerOptions: UIProviderOptions) =>
    root.render(
      <MountInto.Provider value={mountInto}>
        <Host
          clerk={clerk}
          store={store}
          providerProps={fromHost<Omit<MosaicProviderProps, 'children'>>(providerOptions, uiProviderContentPaths)}
        />
      </MountInto.Provider>,
    );

  const ui: UIRoot = {
    mount: mountInto(store),
    update: render,
    destroy() {
      root.unmount();
      container.remove();
    },
  };
  render(options);
  return ui;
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
        <Mounts store={store} />
      </MosaicProvider>
    </ClerkContextProvider>
  );
}

function fromHost<Props>(value: object, paths: readonly string[]): Props {
  // eslint-disable-next-line typescript/consistent-type-assertions -- Props arrive from the DOM untyped; `paths` comes from the definition the compiler checks against these props.
  return mapPaths(value, paths, toNode) as Props;
}

function toNode(value: unknown): ReactNode {
  if (isHostContent(value)) {
    return (
      <HostNode
        mount={value.mount}
        unmount={value.unmount}
      />
    );
  }
  return value === undefined || value === null || typeof value === 'string' || typeof value === 'number' ? value : null;
}
