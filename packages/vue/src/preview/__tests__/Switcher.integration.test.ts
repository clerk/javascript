import type { Clerk } from '@clerk/shared/types';
import { render, screen } from '@testing-library/vue';
import { expect, it, vi } from 'vitest';
import { defineComponent, h, onUnmounted, shallowRef } from 'vue';

import { ClerkInjectionKey } from '../../keys';
import { Switcher } from '../Switcher';
import { UIProvider } from '../UIProvider';

function loadingClerk(): Clerk {
  return Object.assign(Object.create(null), {
    status: 'loading',
    loaded: false,
    on: () => {},
    off: () => {},
    addListener: () => () => {},
  });
}

it('renders a Vue fallback through the real UI root, and tears it down on unmount', async () => {
  const onFallbackUnmounted = vi.fn();
  const Fallback = defineComponent(() => {
    onUnmounted(onFallbackUnmounted);
    return () => h('p', 'Waiting for Clerk');
  });

  const { unmount } = render(
    defineComponent(
      () => () => h(UIProvider, null, { default: () => h(Switcher, null, { fallback: () => [h(Fallback)] }) }),
    ),
    { global: { provide: { [ClerkInjectionKey]: { clerk: shallowRef<Clerk | null>(loadingClerk()) } } } },
  );

  expect(await screen.findByText('Waiting for Clerk')).toBeTruthy();

  unmount();

  expect(screen.queryByText('Waiting for Clerk')).toBeNull();
  expect(onFallbackUnmounted).toHaveBeenCalledTimes(1);
});
