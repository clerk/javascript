import type { UIProviderOptions, UIRootOptions } from '@clerk/mosaic/internal/mount';
import type { Clerk } from '@clerk/shared/types';
import { render } from '@testing-library/vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue';

import { ClerkInjectionKey } from '../../keys';
import type { VueClerkInjectionKeyType } from '../../types';
import type { UIProviderProps } from '../UIProvider';
import { UIProvider } from '../UIProvider';

const ui = vi.hoisted(() => {
  const update = vi.fn((_options: UIProviderOptions) => {});
  const destroy = vi.fn();
  const createUIRoot = vi.fn((_options: UIRootOptions) => ({ mount: vi.fn(), update, destroy }));
  return { createUIRoot, update, destroy };
});

vi.mock('@clerk/mosaic/internal/mount', () => ({ createUIRoot: ui.createUIRoot }));

function renderProvider(props: () => UIProviderProps, clerk = shallowRef<Clerk | null>(fakeClerk())) {
  const context: Partial<VueClerkInjectionKeyType> = { clerk };
  return {
    clerk,
    ...render(
      defineComponent(() => () => h(UIProvider, props(), { default: () => h('p', 'App') })),
      { global: { provide: { [ClerkInjectionKey]: context } } },
    ),
  };
}

function fakeClerk(): Clerk {
  return Object.create(null);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('UIProvider (preview)', () => {
  it('renders its children and creates the root with its options once Clerk is available', async () => {
    const { clerk, getByText } = renderProvider(
      () => ({ experimental: { newProfiles: true }, direction: 'rtl' }),
      shallowRef<Clerk | null>(null),
    );
    await nextTick();
    expect(getByText('App')).toBeTruthy();
    expect(ui.createUIRoot).not.toHaveBeenCalled();

    const instance = fakeClerk();
    clerk.value = instance;
    await nextTick();

    expect(ui.createUIRoot).toHaveBeenCalledTimes(1);
    expect(ui.createUIRoot).toHaveBeenCalledWith({
      clerk: instance,
      experimental: { newProfiles: true },
      direction: 'rtl',
    });
  });

  it('passes new options to the root', async () => {
    const newProfiles = ref(false);
    renderProvider(() => ({ experimental: { newProfiles: newProfiles.value } }));
    await nextTick();

    newProfiles.value = true;
    await nextTick();

    expect(ui.update).toHaveBeenLastCalledWith({ experimental: { newProfiles: true } });
  });

  it('renders profile page components into the nodes the root hands them', async () => {
    const content = defineComponent(() => () => h('p', 'Terms body'));
    const icon = defineComponent(() => () => h('svg', { 'data-testid': 'terms-icon' }));
    renderProvider(() => ({
      profile: {
        userProfileUrl: '/account',
        userProfileProps: {
          pageOrder: ['terms'],
          customPages: [{ label: 'Terms', path: 'terms', icon, content }],
        },
      },
    }));
    await nextTick();
    const profile = ui.createUIRoot.mock.lastCall?.[0].profile;
    const page = profile?.userProfileProps?.customPages?.[0];
    expect(profile).toMatchObject({ userProfileUrl: '/account', userProfileProps: { pageOrder: ['terms'] } });
    expect(page).toMatchObject({ label: 'Terms', path: 'terms' });
    expect(page).not.toHaveProperty('content');
    expect(page).not.toHaveProperty('icon');

    const contentEl = document.createElement('div');
    const iconEl = document.createElement('div');
    document.body.append(contentEl, iconEl);
    page?.mount(contentEl);
    page?.mountIcon?.(iconEl);
    await nextTick();
    expect(contentEl.textContent).toBe('Terms body');
    expect(iconEl.querySelector('[data-testid="terms-icon"]')).not.toBeNull();

    page?.unmount?.(contentEl);
    page?.unmountIcon?.(iconEl);
    await nextTick();
    expect(contentEl.textContent).toBe('');
    expect(iconEl.querySelector('[data-testid="terms-icon"]')).toBeNull();
    contentEl.remove();
    iconEl.remove();
  });

  it('destroys the root when it leaves the page', async () => {
    const { unmount } = renderProvider(() => ({}));
    await nextTick();

    unmount();

    expect(ui.destroy).toHaveBeenCalledTimes(1);
  });
});
