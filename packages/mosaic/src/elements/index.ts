import type { ClerkSwitcherElement } from './switcher/switcher.element';
import { createSwitcherElement } from './switcher/switcher.element';
import type { ClerkUIProviderElement } from './ui-provider/ui-provider.element';
import { createUIProviderElement } from './ui-provider/ui-provider.element';

export type * from './root/root';
export type { ClerkSwitcherElement } from './switcher/switcher.element';
export type { ClerkUIProviderElement } from './ui-provider/ui-provider.element';

declare global {
  interface HTMLElementTagNameMap {
    'clerk-ui-provider': ClerkUIProviderElement;
    'clerk-switcher': ClerkSwitcherElement;
  }
}

/**
 * Registers `<clerk-ui-provider>` and `<clerk-switcher>`. Elements already on the page upgrade
 * and keep any properties set on them. Calling it again, or on the server, does nothing.
 *
 * @example
 * ```ts
 * defineElements();
 * provider.clerk = clerk;
 * switcher.props = { mode: 'user' };
 * ```
 */
export function defineElements(): void {
  if (typeof customElements === 'undefined') {
    return;
  }
  define('clerk-ui-provider', createUIProviderElement);
  define('clerk-switcher', createSwitcherElement);
}

function define(tag: keyof HTMLElementTagNameMap, create: () => CustomElementConstructor) {
  if (!customElements.get(tag)) {
    customElements.define(tag, create());
  }
}
