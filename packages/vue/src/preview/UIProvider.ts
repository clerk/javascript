import type { MountedProfile, MountedProfilePage, UIProviderOptions } from '@clerk/mosaic/internal/elements';
import { defineElements } from '@clerk/mosaic/internal/elements';
import type { Component, ExtractPublicPropTypes, InjectionKey, PropType } from 'vue';
import { defineComponent, h, inject, provide } from 'vue';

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

const UIProviderKey: InjectionKey<true> = Symbol('UIProvider');

export const UIProvider = defineComponent({
  name: 'UIProvider',
  props: uiProviderProps,
  setup(props, { slots }) {
    defineElements();
    provide(UIProviderKey, true);
    const clerk = useClerk();
    const bridge = useDomBridge();

    return () =>
      h('clerk-ui-provider', { '.clerk': clerk.value ?? undefined, '.options': toRootOptions(props, bridge) }, [
        slots.default?.(),
        ...bridge.portals.value,
      ]);
  },
});

export function assertInsideUIProvider(component: string): void {
  if (!inject(UIProviderKey, false)) {
    throw new Error(`<${component} /> must be used inside <UIProvider>.`);
  }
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
