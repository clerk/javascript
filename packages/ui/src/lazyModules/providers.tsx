import { deprecated } from '@clerk/shared/deprecated';
import type { ModuleManager } from '@clerk/shared/moduleManager';
import { UNSAFE_PortalProvider } from '@clerk/shared/react';
import React, { Suspense, useEffect } from 'react';

import { ClerkContextProvider, EnvironmentProvider, ModuleManagerProvider, OptionsProvider } from '../contexts';
import { AppearanceProvider } from '../customizables';
import type { FlowMetadata } from '../elements/contexts';
import { FlowMetadataProvider } from '../elements/contexts';
import { Drawer } from '../elements/Drawer';
import { Modal } from '../elements/Modal';
import type { Appearance } from '../internal/appearance';
import { Portal, VirtualBodyRootPortal } from '../portal';
import { VirtualRouter } from '../router';
import type { ThemableCssProp } from '../styledSystem';
import { InternalThemeProvider } from '../styledSystem';
import { StyleCacheProvider } from '../styledSystem/StyleCacheProvider';
import type { AvailableComponentCtx } from '../types';
import type { ClerkComponentName, DrawerModuleName, ModalModuleName } from './components';
import { ClerkComponents, drawerModules, modalCompanionModules, modalModules } from './components';
import { createLoadable, gate, useLoaded } from './loadable';

const OrganizationSwitcherPrefetch = gate(
  createLoadable(
    'OrganizationSwitcherPrefetch',
    () => import(/* webpackChunkName: "prefetchorganizationlist" */ '../components/prefetch-organization-list'),
  ),
  module => module.OrganizationSwitcherPrefetch,
);

type LazyProvidersProps = React.PropsWithChildren<{
  clerk: any;
  environment: any;
  options: any;
  moduleManager: ModuleManager;
  children: any;
}>;

export const LazyProviders = (props: LazyProvidersProps) => {
  return (
    <StyleCacheProvider
      nonce={props.options.nonce}
      cssLayerName={props.options.appearance?.cssLayerName}
    >
      <ModuleManagerProvider moduleManager={props.moduleManager}>
        <ClerkContextProvider clerk={props.clerk}>
          <EnvironmentProvider value={props.environment}>
            <OptionsProvider value={props.options}>{props.children}</OptionsProvider>
          </EnvironmentProvider>
        </ClerkContextProvider>
      </ModuleManagerProvider>
    </StyleCacheProvider>
  );
};

type _AppearanceProviderProps = Parameters<typeof AppearanceProvider>[0];
type AppearanceProviderProps = {
  globalAppearance?: _AppearanceProviderProps['globalAppearance'];
  appearanceKey: _AppearanceProviderProps['appearanceKey'];
  componentAppearance?: _AppearanceProviderProps['appearance'];
};
type LazyComponentRendererProps = React.PropsWithChildren<
  {
    node: PortalProps['node'];
    componentName: any;
    componentProps: any;
  } & AppearanceProviderProps
>;

type PortalProps = Parameters<typeof Portal>[0];

export const LazyComponentRenderer = (props: LazyComponentRendererProps) => {
  if (props?.componentProps?.routing === 'virtual') {
    deprecated('routing="virtual"', 'Use routing="hash" instead.');
  }
  return (
    <AppearanceProvider
      globalAppearance={props.globalAppearance}
      appearanceKey={props.appearanceKey}
      appearance={props.componentAppearance}
    >
      <UNSAFE_PortalProvider getContainer={props?.componentProps?.getContainer}>
        <Portal
          node={props.node}
          component={
            ClerkComponents[props.componentName as ClerkComponentName] as React.ComponentType<
              Omit<AvailableComponentCtx, 'componentName'>
            >
          }
          props={props.componentProps}
          componentName={props.componentName}
        />
      </UNSAFE_PortalProvider>
    </AppearanceProvider>
  );
};

type ModalProps = React.ComponentProps<typeof Modal>;

type LazyModalRendererProps = React.PropsWithChildren<
  {
    componentName: ModalModuleName;
    flowName?: FlowMetadata['flow'];
    startPath?: string;
    onClose?: ModalProps['handleClose'];
    onExternalNavigate?: () => void;
    modalContainerSx?: ThemableCssProp;
    modalContentSx?: ThemableCssProp;
    canCloseModal?: boolean;
    modalId?: string;
    modalStyle?: React.CSSProperties;
    getContainer: () => HTMLElement | null;
  } & AppearanceProviderProps
>;

export const LazyModalRenderer = (props: LazyModalRendererProps) => {
  const module = useLoaded<unknown>(modalModules[props.componentName], { onFailed: props.onClose });
  useEffect(() => {
    modalCompanionModules[props.componentName]?.forEach(companion => void companion.load().catch(() => {}));
  }, [props.componentName]);
  if (module === undefined) {
    return null;
  }

  return (
    <Suspense fallback={''}>
      <AppearanceProvider
        globalAppearance={props.globalAppearance}
        appearanceKey={props.appearanceKey}
        appearance={props.componentAppearance}
      >
        <FlowMetadataProvider flow={props.flowName || ('' as any)}>
          <InternalThemeProvider>
            <UNSAFE_PortalProvider getContainer={props.getContainer}>
              <Modal
                id={props.modalId}
                style={props.modalStyle}
                handleClose={props.onClose}
                containerSx={props.modalContainerSx}
                contentSx={props.modalContentSx}
                canCloseModal={props.canCloseModal}
              >
                {props.startPath ? (
                  <Suspense>
                    <VirtualRouter
                      startPath={props.startPath}
                      onExternalNavigate={props.onExternalNavigate}
                    >
                      {props.children}
                    </VirtualRouter>
                  </Suspense>
                ) : (
                  props.children
                )}
              </Modal>
            </UNSAFE_PortalProvider>
          </InternalThemeProvider>
        </FlowMetadataProvider>
      </AppearanceProvider>
    </Suspense>
  );
};

type DrawerProps = Parameters<typeof Drawer.Root>[0];

type LazyDrawerRendererProps = React.PropsWithChildren<
  {
    componentName: DrawerModuleName;
    flowName?: FlowMetadata['flow'];
    open: DrawerProps['open'];
    onOpenChange: DrawerProps['onOpenChange'];
    portalId?: string;
    portalRoot?: HTMLElement | null | undefined;
  } & AppearanceProviderProps
>;

export const LazyDrawerRenderer = (props: LazyDrawerRendererProps) => {
  const module = useLoaded<unknown>(drawerModules[props.componentName], {
    enabled: props.open,
    onFailed: () => props.onOpenChange(false),
  });
  if (module === undefined) {
    return null;
  }

  return (
    <Suspense fallback={''}>
      <VirtualRouter startPath=''>
        <AppearanceProvider
          globalAppearance={props.globalAppearance}
          appearanceKey={props.appearanceKey}
          appearance={props.componentAppearance}
        >
          <FlowMetadataProvider flow={props.flowName || ('' as any)}>
            <InternalThemeProvider>
              <Drawer.Root
                open={props.open}
                onOpenChange={props.onOpenChange}
                strategy={props.portalId || props.portalRoot ? 'absolute' : 'fixed'}
                portalProps={{
                  id: props.portalId ? props.portalId : undefined,
                  root: props.portalRoot ? props.portalRoot : undefined,
                }}
              >
                <Drawer.Overlay />
                {props.children}
              </Drawer.Root>
            </InternalThemeProvider>
          </FlowMetadataProvider>
        </AppearanceProvider>
      </VirtualRouter>
    </Suspense>
  );
};

/**
 * This component automatically mounts, without a user action, for the impersonation button and the keyless prompt.
 * Each one's chunk loads only when it's shown.
 */
export const LazyImpersonationFabProvider = (
  props: React.PropsWithChildren<{ globalAppearance: Appearance | undefined }>,
) => {
  return (
    <Suspense>
      <VirtualRouter startPath=''>
        <AppearanceProvider
          globalAppearance={props.globalAppearance}
          appearanceKey={'impersonationFab'}
        >
          {props.children}
        </AppearanceProvider>
      </VirtualRouter>
    </Suspense>
  );
};

export const LazyEnableOrganizationsPromptProvider = (
  props: React.PropsWithChildren<{ globalAppearance: Appearance | undefined }>,
) => {
  return (
    <Suspense>
      <VirtualRouter startPath=''>
        <AppearanceProvider
          globalAppearance={props.globalAppearance}
          appearanceKey={'enableOrganizationsPrompt'}
        >
          {props.children}
        </AppearanceProvider>
      </VirtualRouter>
    </Suspense>
  );
};

type LazyOneTapRendererProps = React.PropsWithChildren<
  {
    componentProps: any;
    startPath: string;
  } & Omit<AppearanceProviderProps, 'appearanceKey'>
>;

export const LazyOneTapRenderer = (props: LazyOneTapRendererProps) => {
  return (
    <AppearanceProvider
      globalAppearance={props.globalAppearance}
      appearanceKey={'oneTap'}
      appearance={props.componentAppearance}
    >
      <VirtualBodyRootPortal
        startPath={props.startPath}
        component={ClerkComponents['GoogleOneTap']}
        props={props.componentProps}
        componentName={'GoogleOneTap'}
      />
    </AppearanceProvider>
  );
};

export { OrganizationSwitcherPrefetch };
