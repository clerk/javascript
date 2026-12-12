import type { MountableComponents } from '@clerk/mosaic/internal/elements';
import type { Clerk } from '@clerk/shared/types';
import { render } from '@testing-library/vue';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue';

import { ClerkInjectionKey } from '../../keys';
import type { VueClerkInjectionKeyType } from '../../types';
import { Switcher } from '../Switcher';
import { UIProvider } from '../UIProvider';

vi.mock('@clerk/mosaic/internal/elements', () => ({ defineElements: vi.fn() }));

function renderWithClerk(component: ReturnType<typeof defineComponent>, clerk = shallowRef<Clerk | null>(fakeClerk())) {
  const context: Partial<VueClerkInjectionKeyType> = { clerk };
  const app = defineComponent(() => () => h(UIProvider, null, { default: () => h(component) }));
  return { clerk, ...render(app, { global: { provide: { [ClerkInjectionKey]: context } } }) };
}

function switcherProps(container: Element): MountableComponents['Switcher'] | undefined {
  const element = container.querySelector('clerk-switcher');
  return element ? Reflect.get(element, 'props') : undefined;
}

function fakeClerk(): Clerk {
  return Object.create(null);
}

describe('Switcher (preview)', () => {
  it('renders a switcher element with its props, and passes new ones', async () => {
    const showTriggerLabel = ref(false);
    const { container } = renderWithClerk(
      defineComponent(() => () => h(Switcher, { showTriggerLabel: showTriggerLabel.value })),
    );
    await nextTick();
    expect(switcherProps(container)).toEqual({ mode: 'combined', showTriggerLabel: false });

    showTriggerLabel.value = true;
    await nextTick();

    expect(switcherProps(container)).toEqual({ mode: 'combined', showTriggerLabel: true });
  });

  it('passes only the options the chosen mode takes', async () => {
    const { container } = renderWithClerk(
      defineComponent(() => () => h(Switcher, { mode: 'user', hidePersonal: true, signInUrl: '/sign-in' })),
    );
    await nextTick();

    expect(switcherProps(container)).toEqual({ mode: 'user', signInUrl: '/sign-in' });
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

    const [item] = switcherProps(container)?.customMenuItems ?? [];
    expect(item).toMatchObject({ id: 'support', label: 'Contact support', onClick });
    expect(item).not.toHaveProperty('icon');

    const el = document.createElement('div');
    document.body.appendChild(el);
    item?.mountIcon?.(el);
    await nextTick();
    expect(el.querySelector('[data-testid="support-icon"]')).not.toBeNull();

    item?.unmountIcon?.(el);
    await nextTick();
    expect(el.querySelector('[data-testid="support-icon"]')).toBeNull();
    el.remove();
  });

  it('keeps the same icon callbacks across updates, so the icon is not remounted', async () => {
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
    const mounted = switcherProps(container)?.customMenuItems?.[0];

    showTriggerLabel.value = true;
    await nextTick();
    const updated = switcherProps(container)?.customMenuItems?.[0];

    expect(updated).not.toBe(mounted);
    expect(updated?.mountIcon).toBe(mounted?.mountIcon);
    expect(updated?.unmountIcon).toBe(mounted?.unmountIcon);
  });

  it('renders the fallback slot into the node the switcher hands it', async () => {
    const { container } = renderWithClerk(
      defineComponent(() => () => h(Switcher, null, { fallback: () => h('p', 'Waiting for Clerk') })),
    );
    await nextTick();
    const props = switcherProps(container);
    expect(props).not.toHaveProperty('fallback');

    const el = document.createElement('div');
    document.body.appendChild(el);
    props?.mountFallback?.(el);
    await nextTick();
    expect(el.textContent).toBe('Waiting for Clerk');

    props?.unmountFallback?.(el);
    await nextTick();
    expect(el.textContent).toBe('');
    el.remove();
  });

  it('passes how the create-organization flow opens', async () => {
    const { container } = renderWithClerk(
      defineComponent(() => () => h(Switcher, { mode: 'organization', createOrganizationMode: 'modal' })),
    );
    await nextTick();

    expect(switcherProps(container)).toEqual({ mode: 'organization', createOrganizationMode: 'modal' });
  });

  it('asks for a UIProvider when there is none above it', () => {
    const context: Partial<VueClerkInjectionKeyType> = { clerk: shallowRef<Clerk | null>(fakeClerk()) };
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(() => render(Switcher, { global: { provide: { [ClerkInjectionKey]: context } } })).toThrow(
      '<Switcher /> must be used inside <UIProvider>.',
    );
  });
});
