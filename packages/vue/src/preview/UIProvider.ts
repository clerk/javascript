import type { UIProviderOptions } from '@clerk/mosaic/internal/elements';
import {
  defineElements,
  mapPaths,
  uiProviderContentPaths,
  uiProviderOptionNames,
} from '@clerk/mosaic/internal/elements';
import type { Component, DefineSetupFnComponent, InjectionKey } from 'vue';
import { computed, defineComponent, h, inject, provide } from 'vue';

import { useClerk } from '../composables/useClerk';
import { useDomBridge } from './domBridge';

export type UIProviderProps = UIProviderOptions<Component>;
export type ProfileOptions = NonNullable<UIProviderProps['profile']>;
export type ProfilePage = NonNullable<NonNullable<ProfileOptions['userProfileProps']>['customPages']>[number];

const UIProviderKey: InjectionKey<true> = Symbol('UIProvider');

export const UIProvider: DefineSetupFnComponent<UIProviderProps> = defineComponent({
  name: 'UIProvider',
  props: Object.fromEntries(uiProviderOptionNames.map(name => [name, null])),
  setup(props, { slots }) {
    defineElements();
    provide(UIProviderKey, true);
    const clerk = useClerk();
    const bridge = useDomBridge();
    const options = computed(() => mapPaths({ ...props }, uiProviderContentPaths, bridge.content));

    return () =>
      h(
        'clerk-ui-provider',
        {
          '.clerk': clerk.value ?? undefined,
          '.options': options.value,
        },
        [slots.default?.(), bridge.portals()],
      );
  },
});

export function assertInsideUIProvider(component: string): void {
  if (!inject(UIProviderKey, false)) {
    throw new Error(`<${component} /> must be used inside <UIProvider>.`);
  }
}
