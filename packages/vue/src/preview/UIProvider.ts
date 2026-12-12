import type { MountedProfile, MountedProfilePage, UIProviderOptions, UIRoot } from '@clerk/mosaic/internal/mount';
import { createUIRoot } from '@clerk/mosaic/internal/mount';
import type { Component, ExtractPublicPropTypes, InjectionKey, PropType, ShallowRef } from 'vue';
import { defineComponent, inject, onUnmounted, provide, shallowRef, watch } from 'vue';

import { useClerk } from '../composables/useClerk';
import { useDomBridge } from './domBridge';

type ProfileProps<Key extends 'userProfileProps' | 'organizationProfileProps'> = Omit<
  NonNullable<MountedProfile[Key]>,
  'customPages'
> & { customPages?: ProfilePage[] };

export type ProfilePage = Omit<MountedProfilePage, 'mount' | 'unmount' | 'mountIcon' | 'unmountIcon'> & {
  icon?: Component;
  content: Component;
};

export type ProfileOptions = Omit<MountedProfile, 'userProfileProps' | 'organizationProfileProps'> & {
  userProfileProps?: ProfileProps<'userProfileProps'>;
  organizationProfileProps?: ProfileProps<'organizationProfileProps'>;
};

const uiProviderProps = {
  direction: { type: String as PropType<UIProviderOptions['direction']>, default: undefined },
  localization: { type: Object as PropType<UIProviderOptions['localization']>, default: undefined },
  experimental: { type: Object as PropType<UIProviderOptions['experimental']>, default: undefined },
  routing: { type: Object as PropType<UIProviderOptions['routing']>, default: undefined },
  profile: { type: Object as PropType<ProfileOptions>, default: undefined },
};

export type UIProviderProps = ExtractPublicPropTypes<typeof uiProviderProps>;

const UIRootKey: InjectionKey<ShallowRef<UIRoot | null>> = Symbol('UIRoot');

export const UIProvider = defineComponent({
  name: 'UIProvider',
  props: uiProviderProps,
  setup(props, { slots }) {
    const clerk = useClerk();
    const bridge = useDomBridge();
    const root = shallowRef<UIRoot | null>(null);
    provide(UIRootKey, root);
    const toOptions = () => toRootOptions(props, bridge);

    watch(
      clerk,
      instance => {
        if (instance && !root.value) {
          root.value = createUIRoot({ clerk: instance, ...toOptions() });
        }
      },
      { immediate: true },
    );

    watch(toOptions, next => root.value?.update(next));

    onUnmounted(() => root.value?.destroy());

    return () => [slots.default?.(), ...bridge.portals.value];
  },
});

export function useUIRoot(component: string): ShallowRef<UIRoot | null> {
  const root = inject(UIRootKey, null);
  if (!root) {
    throw new Error(`<${component} /> must be used inside <UIProvider>.`);
  }
  return root;
}

function toRootOptions(
  { profile, ...props }: UIProviderProps,
  bridge: ReturnType<typeof useDomBridge>,
): UIProviderOptions {
  const toPage = ({ icon, content, ...page }: ProfilePage): MountedProfilePage => ({
    ...page,
    ...bridge.component(content),
    ...bridge.icon(icon),
  });
  if (!profile) {
    return props;
  }
  return {
    ...props,
    profile: {
      ...profile,
      userProfileProps: profile.userProfileProps && {
        ...profile.userProfileProps,
        customPages: profile.userProfileProps.customPages?.map(toPage),
      },
      organizationProfileProps: profile.organizationProfileProps && {
        ...profile.organizationProfileProps,
        customPages: profile.organizationProfileProps.customPages?.map(toPage),
      },
    },
  };
}
