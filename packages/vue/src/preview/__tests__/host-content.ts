import type { HostContent } from '@clerk/mosaic/internal/elements';
import { isHostContent } from '@clerk/mosaic/internal/elements';
import { nextTick } from 'vue';

export function hostContent(value: unknown): HostContent {
  if (!isHostContent(value)) {
    throw new Error('Expected content the element can mount.');
  }
  return value;
}

export async function mountInto(content: unknown) {
  const { mount, unmount } = hostContent(content);
  const el = document.createElement('div');
  document.body.appendChild(el);
  mount(el);
  await nextTick();
  return {
    el,
    unmount: async () => {
      unmount?.(el);
      await nextTick();
      el.remove();
    },
  };
}
