import type { ClerkComponentElement } from './component/component.element';
import { createComponentElement } from './component/component.element';
import { profileDefinition } from './profile/profile.definition';
import { switcherDefinition } from './switcher/switcher.definition';
import type { ClerkUIProviderElement } from './ui-provider/ui-provider.element';
import { createUIProviderElement } from './ui-provider/ui-provider.element';

export type * from './root/root';
export type { ClerkComponentElement } from './component/component.element';
export type {
  ContentKeys,
  ElementDefinition,
  ElementProps,
  Flat,
  HostContent,
  PropSpec,
  WithContent,
} from './definition';
export { contentPathsOf, isHostContent, mapPaths } from './definition';
export { uiProviderContentPaths, uiProviderOptionNames } from './root/root';
export type { ClerkUIProviderElement } from './ui-provider/ui-provider.element';
export { profileDefinition } from './profile/profile.definition';
export { switcherDefinition } from './switcher/switcher.definition';

declare global {
  interface HTMLElementTagNameMap {
    'clerk-ui-provider': ClerkUIProviderElement;
    'clerk-switcher': ClerkComponentElement<'Switcher'>;
    'clerk-profile': ClerkComponentElement<'Profile'>;
  }
}

/**
 * Registers `<clerk-ui-provider>` and an element for each Clerk component, such as `<clerk-switcher>`.
 * Elements already on the page upgrade and keep any properties set on them. Calling it again, or on
 * the server, does nothing.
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
  define(switcherDefinition.tag, () => createComponentElement(switcherDefinition));
  define(profileDefinition.tag, () => createComponentElement(profileDefinition));
}

function define(tag: string, create: () => CustomElementConstructor) {
  if (!customElements.get(tag)) {
    customElements.define(tag, create());
  }
}
