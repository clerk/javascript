import type { ElementProps } from '@clerk/mosaic/internal/elements';
import type { Clerk } from '@clerk/shared/types';
import { render } from '@testing-library/vue';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue';

import { ClerkInjectionKey } from '../../keys';
import type { VueClerkInjectionKeyType } from '../../types';
import { Switcher } from '../Switcher';
import { UIProvider } from '../UIProvider';
import { mountInto } from './host-content';

vi.mock('@clerk/mosaic/internal/elements', async importOriginal => ({
  ...(await importOriginal<object>()),
  defineElements: vi.fn(),
}));

function renderWithClerk(component: ReturnType<typeof defineComponent>) {
  const context: Partial<VueClerkInjectionKeyType> = { clerk: shallowRef<Clerk | null>(Object.create(null)) };
  const app = defineComponent(() => () => h(UIProvider, null, { default: () => h(component) }));
  return render(app, { global: { provide: { [ClerkInjectionKey]: context } } });
}

function elementProps(container: Element): ElementProps<'Switcher'> {
  return container.querySelector('clerk-switcher')?.props ?? {};
}

describe('Switcher (preview)', () => {
  it('renders a switcher element with its props, and passes new ones', async () => {
    const showTriggerLabel = ref(false);
    const { container } = renderWithClerk(
      defineComponent(() => () => h(Switcher, { mode: 'user', showTriggerLabel: showTriggerLabel.value })),
    );
    await nextTick();
    expect(elementProps(container)).toEqual({ mode: 'user', showTriggerLabel: false });

    showTriggerLabel.value = true;
    await nextTick();

    expect(elementProps(container)).toEqual({ mode: 'user', showTriggerLabel: true });
  });

  it('leaves a boolean prop the app does not set unset, so the component default applies', async () => {
    const { container } = renderWithClerk(defineComponent(() => () => h(Switcher)));
    await nextTick();

    expect(elementProps(container).showTriggerLabel).toBeUndefined();
  });

  it('reads a boolean prop written without a value as true, as in a template', async () => {
    const { container } = renderWithClerk(defineComponent(() => () => h(Switcher, { 'hide-personal': '' })));
    await nextTick();

    expect(elementProps(container).hidePersonal).toBe(true);
  });

  it('renders a menu item icon component into the node the switcher hands it', async () => {
    const icon = defineComponent(() => () => h('svg', { 'data-testid': 'support-icon' }));
    const onClick = vi.fn();
    const { container } = renderWithClerk(
      defineComponent(
        () => () => h(Switcher, { customMenuItems: [{ id: 'support', label: 'Contact support', onClick, icon }] }),
      ),
    );
    await nextTick();
    const [item] = elementProps(container).customMenuItems ?? [];
    expect(item).toMatchObject({ id: 'support', label: 'Contact support', onClick });

    const node = await mountInto(item?.icon);
    expect(node.el.querySelector('[data-testid="support-icon"]')).not.toBeNull();

    await node.unmount();
    expect(node.el.querySelector('[data-testid="support-icon"]')).toBeNull();
  });

  it('keeps the same icon content across updates, so the icon is not remounted', async () => {
    const icon = defineComponent(() => () => h('svg'));
    const showTriggerLabel = ref(false);
    const { container } = renderWithClerk(
      defineComponent(
        () => () =>
          h(Switcher, {
            showTriggerLabel: showTriggerLabel.value,
            customMenuItems: [{ id: 'support', label: 'Contact support', onClick: () => {}, icon }],
          }),
      ),
    );
    await nextTick();
    const [mounted] = elementProps(container).customMenuItems ?? [];

    showTriggerLabel.value = true;
    await nextTick();
    const [updated] = elementProps(container).customMenuItems ?? [];

    expect(updated).not.toBe(mounted);
    expect(updated?.icon).toBe(mounted?.icon);
  });

  it('renders the fallback slot into the node the switcher hands it, and keeps it across updates', async () => {
    const showTriggerLabel = ref(false);
    const { container } = renderWithClerk(
      defineComponent(
        () => () =>
          h(Switcher, { showTriggerLabel: showTriggerLabel.value }, { fallback: () => h('p', 'Waiting for Clerk') }),
      ),
    );
    await nextTick();
    const { fallback } = elementProps(container);

    showTriggerLabel.value = true;
    await nextTick();
    expect(elementProps(container).fallback).toBe(fallback);

    const node = await mountInto(fallback);
    expect(node.el.textContent).toBe('Waiting for Clerk');

    await node.unmount();
    expect(node.el.textContent).toBe('');
  });

  it('keeps sending the same props when it re-renders to show its own slot content', async () => {
    const { container } = renderWithClerk(
      defineComponent(() => () => h(Switcher, { mode: 'user' }, { fallback: () => h('p', 'Waiting for Clerk') })),
    );
    await nextTick();
    const props = elementProps(container);

    const node = await mountInto(props.fallback);
    expect(node.el.textContent).toBe('Waiting for Clerk');

    expect(elementProps(container)).toBe(props);
    await node.unmount();
  });

  it('passes no fallback when the app gives none', async () => {
    const { container } = renderWithClerk(defineComponent(() => () => h(Switcher)));
    await nextTick();

    expect(elementProps(container).fallback).toBeUndefined();
  });

  it('asks for a UIProvider when there is none above it', () => {
    const context: Partial<VueClerkInjectionKeyType> = { clerk: shallowRef<Clerk | null>(Object.create(null)) };
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(() => render(Switcher, { global: { provide: { [ClerkInjectionKey]: context } } })).toThrow(
      '<Switcher /> must be used inside <UIProvider>.',
    );
  });
});
