import type { MountableComponents, MountedSwitcherMenuItem } from '@clerk/mosaic/internal/elements';
import type { Component, ExtractPublicPropTypes, PropType, SlotsType, VNode } from 'vue';
import { defineComponent, h } from 'vue';

import type { DomBridge } from './domBridge';
import { useDomBridge } from './domBridge';
import { assertInsideUIProvider } from './UIProvider';

type MountSwitcherProps = MountableComponents['Switcher'];
type CombinedProps = Extract<MountSwitcherProps, { mode?: 'combined' }>;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type SwitcherMenuItem = DistributiveOmit<MountedSwitcherMenuItem, 'mountIcon' | 'unmountIcon'> & {
  icon?: Component;
};

const switcherProps = {
  mode: { type: String as PropType<MountSwitcherProps['mode']>, default: undefined },
  triggerVariant: { type: String as PropType<CombinedProps['triggerVariant']>, default: undefined },
  showTriggerLabel: { type: Boolean, default: undefined },
  triggerBadge: { type: [Boolean, Function] as PropType<CombinedProps['triggerBadge']>, default: undefined },
  menuItemOrder: { type: Array as PropType<CombinedProps['menuItemOrder']>, default: undefined },
  customMenuItems: { type: Array as PropType<SwitcherMenuItem[]>, default: undefined },
  signInUrl: { type: String, default: undefined },
  afterSwitchSessionUrl: { type: String, default: undefined },
  hidePersonal: { type: Boolean, default: undefined },
  skipInvitationScreen: { type: Boolean, default: undefined },
  createOrganizationUrl: { type: String, default: undefined },
  createOrganizationMode: { type: String as PropType<'modal' | 'navigation'>, default: undefined },
  afterSelectOrganizationUrl: {
    type: [String, Function] as PropType<CombinedProps['afterSelectOrganizationUrl']>,
    default: undefined,
  },
  afterSelectPersonalUrl: {
    type: [String, Function] as PropType<CombinedProps['afterSelectPersonalUrl']>,
    default: undefined,
  },
  afterCreateOrganizationUrl: {
    type: [String, Function] as PropType<CombinedProps['afterCreateOrganizationUrl']>,
    default: undefined,
  },
};

export type SwitcherProps = ExtractPublicPropTypes<typeof switcherProps>;

export const Switcher = defineComponent({
  name: 'Switcher',
  props: switcherProps,
  slots: Object as SlotsType<{ fallback?: () => VNode[] }>,
  setup(props, { slots }) {
    assertInsideUIProvider('Switcher');
    const bridge = useDomBridge();
    const fallback = bridge.slot(() => slots.fallback);

    return () => [
      h('clerk-switcher', { '.props': toMountProps(props, bridge, slots.fallback ? fallback : undefined) }),
      ...bridge.portals.value,
    ];
  },
});

function toMountProps(
  props: SwitcherProps,
  bridge: ReturnType<typeof useDomBridge>,
  fallback: DomBridge | undefined,
): MountSwitcherProps {
  const shared = {
    showTriggerLabel: props.showTriggerLabel,
    triggerBadge: props.triggerBadge,
    menuItemOrder: props.menuItemOrder,
    customMenuItems: props.customMenuItems?.map(({ icon, ...item }) => ({ ...item, ...bridge.icon(icon) })),
    mountFallback: fallback?.mount,
    unmountFallback: fallback?.unmount,
  };
  const user = {
    signInUrl: props.signInUrl,
    afterSwitchSessionUrl: props.afterSwitchSessionUrl,
  };
  const organization = {
    hidePersonal: props.hidePersonal,
    skipInvitationScreen: props.skipInvitationScreen,
    afterSelectOrganizationUrl: props.afterSelectOrganizationUrl,
    afterSelectPersonalUrl: props.afterSelectPersonalUrl,
    afterCreateOrganizationUrl: props.afterCreateOrganizationUrl,
    ...createOrganizationOptions(props.createOrganizationUrl, props.createOrganizationMode),
  };

  if (props.mode === 'user') {
    return { mode: 'user', ...shared, ...user };
  }
  if (props.mode === 'organization') {
    return { mode: 'organization', ...shared, ...organization };
  }
  return { mode: 'combined', triggerVariant: props.triggerVariant, ...shared, ...user, ...organization };
}

function createOrganizationOptions(
  url: string | undefined,
  mode: 'modal' | 'navigation' | undefined,
):
  | { createOrganizationUrl: string; createOrganizationMode?: 'navigation' }
  | { createOrganizationUrl?: never; createOrganizationMode?: 'modal' } {
  if (url) {
    return mode === 'navigation'
      ? { createOrganizationUrl: url, createOrganizationMode: mode }
      : { createOrganizationUrl: url };
  }
  return mode === 'modal' ? { createOrganizationMode: mode } : {};
}
