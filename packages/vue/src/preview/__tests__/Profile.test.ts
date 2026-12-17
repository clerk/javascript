import type { Clerk } from '@clerk/shared/types';
import { render } from '@testing-library/vue';
import { expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, shallowRef } from 'vue';

import { ClerkInjectionKey } from '../../keys';
import type { VueClerkInjectionKeyType } from '../../types';
import { Profile } from '../Profile';
import { UIProvider } from '../UIProvider';
import { mountInto } from './host-content';

vi.mock('@clerk/mosaic/internal/elements', async importOriginal => ({
  ...(await importOriginal<object>()),
  defineElements: vi.fn(),
}));

it('renders organization page components into the nodes the profile hands them', async () => {
  const content = defineComponent(() => () => h('p', 'Billing body'));
  const context: Partial<VueClerkInjectionKeyType> = { clerk: shallowRef<Clerk | null>(Object.create(null)) };
  const { container } = render(
    defineComponent(
      () => () =>
        h(UIProvider, null, {
          default: () =>
            h(Profile, {
              routing: 'virtual',
              organizationProfileProps: { customPages: [{ label: 'Billing docs', path: 'billing-docs', content }] },
            }),
        }),
    ),
    { global: { provide: { [ClerkInjectionKey]: context } } },
  );
  await nextTick();
  const props = container.querySelector('clerk-profile')?.props;
  const [page] = props?.organizationProfileProps?.customPages ?? [];
  expect(props).toMatchObject({ routing: 'virtual' });
  expect(page).toMatchObject({ label: 'Billing docs', path: 'billing-docs' });

  const node = await mountInto(page?.content);
  expect(node.el.textContent).toBe('Billing body');

  await node.unmount();
  expect(node.el.textContent).toBe('');
});
