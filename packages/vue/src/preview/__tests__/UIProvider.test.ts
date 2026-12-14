import type { UIProviderOptions } from '@clerk/mosaic/internal/elements';
import type { Clerk } from '@clerk/shared/types';
import { render } from '@testing-library/vue';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue';

import { ClerkInjectionKey } from '../../keys';
import type { VueClerkInjectionKeyType } from '../../types';
import type { UIProviderProps } from '../UIProvider';
import { UIProvider } from '../UIProvider';
import { hostContent } from './host-content';

const ui = vi.hoisted(() => ({ defineElements: vi.fn() }));

vi.mock('@clerk/mosaic/internal/elements', async importOriginal => ({
  ...(await importOriginal<object>()),
  defineElements: ui.defineElements,
}));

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

function provider(container: Element) {
  const element = container.querySelector('clerk-ui-provider');
  return {
    clerk: element ? Reflect.get(element, 'clerk') : undefined,
    options: element ? (Reflect.get(element, 'options') as UIProviderOptions | undefined) : undefined,
  };
}

describe('UIProvider (preview)', () => {
  it('keeps sending the same options when it re-renders for something else, such as Clerk loading', async () => {
    const { clerk, container } = renderProvider(() => ({ direction: 'rtl' }), shallowRef<Clerk | null>(null));
    await nextTick();
    const options = provider(container).options;

    clerk.value = fakeClerk();
    await nextTick();

    expect(provider(container).options).toBe(options);
  });

  it('defines the elements and renders its children in a provider element that gets Clerk once available', async () => {
    const { clerk, container, getByText } = renderProvider(
      () => ({ experimental: { newProfiles: true }, direction: 'rtl' }),
      shallowRef<Clerk | null>(null),
    );
    await nextTick();
    expect(ui.defineElements).toHaveBeenCalled();
    expect(container.querySelector('clerk-ui-provider')?.contains(getByText('App'))).toBe(true);
    expect(provider(container)).toEqual({
      clerk: undefined,
      options: { experimental: { newProfiles: true }, direction: 'rtl' },
    });

    const instance = fakeClerk();
    clerk.value = instance;
    await nextTick();

    expect(provider(container).clerk).toBe(instance);
  });

  it('passes new options to the provider element', async () => {
    const newProfiles = ref(false);
    const { container } = renderProvider(() => ({ experimental: { newProfiles: newProfiles.value } }));
    await nextTick();

    newProfiles.value = true;
    await nextTick();

    expect(provider(container).options).toEqual({ experimental: { newProfiles: true } });
  });

  it('renders profile page components into the nodes the provider hands them', async () => {
    const content = defineComponent(() => () => h('p', 'Terms body'));
    const icon = defineComponent(() => () => h('svg', { 'data-testid': 'terms-icon' }));
    const { container } = renderProvider(() => ({
      profile: {
        userProfileUrl: '/account',
        userProfileProps: {
          pageOrder: ['terms'],
          customPages: [{ label: 'Terms', path: 'terms', icon, content }],
        },
      },
    }));
    await nextTick();
    const profile = provider(container).options?.profile;
    const page = profile?.userProfileProps?.customPages?.[0];
    expect(profile).toMatchObject({ userProfileUrl: '/account', userProfileProps: { pageOrder: ['terms'] } });
    expect(page).toMatchObject({ label: 'Terms', path: 'terms' });
    const pageContent = hostContent(page?.content);
    const pageIcon = hostContent(page?.icon);

    const contentEl = document.createElement('div');
    const iconEl = document.createElement('div');
    document.body.append(contentEl, iconEl);
    pageContent.mount(contentEl);
    pageIcon.mount(iconEl);
    await nextTick();
    expect(contentEl.textContent).toBe('Terms body');
    expect(iconEl.querySelector('[data-testid="terms-icon"]')).not.toBeNull();

    pageContent.unmount?.(contentEl);
    pageIcon.unmount?.(iconEl);
    await nextTick();
    expect(contentEl.textContent).toBe('');
    expect(iconEl.querySelector('[data-testid="terms-icon"]')).toBeNull();
    contentEl.remove();
    iconEl.remove();
  });
});
