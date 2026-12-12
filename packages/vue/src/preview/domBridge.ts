import type { Component, Slot } from 'vue';
import { h } from 'vue';

import { useCustomElementPortal } from '../utils/useCustomElementPortal';

export type DomBridge = { mount: (el: HTMLDivElement) => void; unmount: (el: HTMLDivElement) => void };

export function useDomBridge() {
  const portals = useCustomElementPortal();
  const bridges = new WeakMap<Component, DomBridge>();

  const component = (target: Component): DomBridge => {
    const existing = bridges.get(target);
    if (existing) {
      return existing;
    }
    const created: DomBridge = {
      mount: el => portals.mount(el, () => [h(target)]),
      unmount: el => portals.unmount(el),
    };
    bridges.set(target, created);
    return created;
  };

  const slot = (read: () => Slot | undefined): DomBridge => ({
    mount: el => portals.mount(el, () => read()?.() ?? []),
    unmount: el => portals.unmount(el),
  });

  const icon = (target: Component | undefined) => {
    if (!target) {
      return {};
    }
    const { mount, unmount } = component(target);
    return { mountIcon: mount, unmountIcon: unmount };
  };

  return { component, slot, icon, portals: portals.portals };
}
