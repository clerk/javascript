import type { Component, Slot } from 'vue';
import { defineComponent, h } from 'vue';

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

  const content = (value: unknown): unknown => (isComponent(value) ? component(value) : value);

  const Portals = defineComponent(() => () => portals.portals.value);

  return { component, slot, content, portals: () => h(Portals) };
}

function isComponent(value: unknown): value is Component {
  return typeof value === 'function' || (typeof value === 'object' && value !== null);
}
