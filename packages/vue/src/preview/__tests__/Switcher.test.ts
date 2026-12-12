import type { MountableComponents } from '@clerk/mosaic/internal/mount';
import type { Clerk } from '@clerk/shared/types';
import { render } from '@testing-library/vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue';

import { ClerkInjectionKey } from '../../keys';
import type { VueClerkInjectionKeyType } from '../../types';
import { Switcher } from '../Switcher';
import { UIProvider } from '../UIProvider';

const ui = vi.hoisted(() => {
  const update = vi.fn((_props: MountableComponents['Switcher']) => {});
  const unmount = vi.fn();
  const mount = vi.fn((_node: Element, _name: 'Switcher', _props: MountableComponents['Switcher']) => ({
    update,
    unmount,
  }));
  const createUIRoot = vi.fn(() => ({ mount, update: vi.fn(), destroy: vi.fn() }));
  return { createUIRoot, mount, update, unmount };
});

vi.mock('@clerk/mosaic/internal/mount', () => ({ createUIRoot: ui.createUIRoot }));

function renderWithClerk(component: ReturnType<typeof defineComponent>, clerk = shallowRef<Clerk | null>(null)) {
  const context: Partial<VueClerkInjectionKeyType> = { clerk };
  const app = defineComponent(() => () => h(UIProvider, null, { default: () => h(component) }));
  return { clerk, ...render(app, { global: { provide: { [ClerkInjectionKey]: context } } }) };
}

function fakeClerk(): Clerk {
  return Object.create(null);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Switcher (preview)', () => {
  it('mounts into its own element once Clerk is available', async () => {
    const { clerk, container } = renderWithClerk(defineComponent(() => () => h(Switcher, { showTriggerLabel: false })));
    await nextTick();
    expect(ui.mount).not.toHaveBeenCalled();

    const instance = fakeClerk();
    clerk.value = instance;
    await nextTick();

    expect(ui.createUIRoot).toHaveBeenCalledWith({ clerk: instance });
    expect(ui.mount).toHaveBeenCalledTimes(1);
    expect(ui.mount).toHaveBeenCalledWith(container.firstElementChild, 'Switcher', {
      mode: 'combined',
      showTriggerLabel: false,
    });
  });

  it('passes new props to the mounted component', async () => {
    const showTriggerLabel = ref(false);
    renderWithClerk(
      defineComponent(() => () => h(Switcher, { showTriggerLabel: showTriggerLabel.value })),
      shallowRef<Clerk | null>(fakeClerk()),
    );
    await nextTick();

    showTriggerLabel.value = true;
    await nextTick();

    expect(ui.update).toHaveBeenLastCalledWith({ mode: 'combined', showTriggerLabel: true });
  });

  it('passes only the options the chosen mode takes', async () => {
    renderWithClerk(
      defineComponent(() => () => h(Switcher, { mode: 'user', hidePersonal: true, signInUrl: '/sign-in' })),
      shallowRef<Clerk | null>(fakeClerk()),
    );
    await nextTick();

    expect(ui.mount).toHaveBeenCalledWith(expect.any(HTMLElement), 'Switcher', {
      mode: 'user',
      signInUrl: '/sign-in',
    });
  });

  it('renders a menu item icon component into the node the switcher hands it', async () => {
    const icon = defineComponent(() => () => h('svg', { 'data-testid': 'support-icon' }));
    const onClick = vi.fn();
    renderWithClerk(
      defineComponent(
        () => () => h(Switcher, { customMenuItems: [{ id: 'support', label: 'Contact support', onClick, icon }] }),
      ),
      shallowRef<Clerk | null>(fakeClerk()),
    );
    await nextTick();

    const [item] = ui.mount.mock.lastCall?.[2].customMenuItems ?? [];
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
    renderWithClerk(
      defineComponent(
        () => () =>
          h(Switcher, {
            showTriggerLabel: showTriggerLabel.value,
            customMenuItems: [{ id: 'support', label: 'Contact support', onClick: () => {}, icon }],
          }),
      ),
      shallowRef<Clerk | null>(fakeClerk()),
    );
    await nextTick();
    const mounted = ui.mount.mock.lastCall?.[2].customMenuItems?.[0];

    showTriggerLabel.value = true;
    await nextTick();
    const updated = ui.update.mock.lastCall?.[0].customMenuItems?.[0];

    expect(updated?.mountIcon).toBe(mounted?.mountIcon);
    expect(updated?.unmountIcon).toBe(mounted?.unmountIcon);
  });

  it('renders the fallback slot into the node the switcher hands it', async () => {
    renderWithClerk(
      defineComponent(() => () => h(Switcher, null, { fallback: () => h('p', 'Waiting for Clerk') })),
      shallowRef<Clerk | null>(fakeClerk()),
    );
    await nextTick();
    const props = ui.mount.mock.lastCall?.[2];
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
    renderWithClerk(
      defineComponent(() => () => h(Switcher, { mode: 'organization', createOrganizationMode: 'modal' })),
      shallowRef<Clerk | null>(fakeClerk()),
    );
    await nextTick();

    expect(ui.mount).toHaveBeenCalledWith(expect.any(HTMLElement), 'Switcher', {
      mode: 'organization',
      createOrganizationMode: 'modal',
    });
  });

  it('unmounts the component when it leaves the page', async () => {
    const { unmount } = renderWithClerk(
      defineComponent(() => () => h(Switcher)),
      shallowRef<Clerk | null>(fakeClerk()),
    );
    await nextTick();

    unmount();

    expect(ui.unmount).toHaveBeenCalledTimes(1);
  });

  it('shares one root between every component on the same Clerk instance', async () => {
    renderWithClerk(
      defineComponent(() => () => [h(Switcher), h(Switcher)]),
      shallowRef<Clerk | null>(fakeClerk()),
    );
    await nextTick();

    expect(ui.mount).toHaveBeenCalledTimes(2);
    expect(ui.createUIRoot).toHaveBeenCalledTimes(1);
  });

  it('asks for a UIProvider when there is none above it', () => {
    const context: Partial<VueClerkInjectionKeyType> = { clerk: shallowRef<Clerk | null>(fakeClerk()) };
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(() => render(Switcher, { global: { provide: { [ClerkInjectionKey]: context } } })).toThrow(
      '<Switcher /> must be used inside <UIProvider>.',
    );
  });
});
