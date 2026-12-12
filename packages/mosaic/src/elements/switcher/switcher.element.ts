import { UIRootRequestEvent, upgradeProperty } from '../context';
import type { MountableComponents, MountHandle, UIRoot } from '../root/root';
import { switcherAttributes, toSwitcherProps } from './switcher.attributes';

/**
 * `<clerk-switcher>`: renders `Switcher` inside the nearest `<clerk-ui-provider>`, from its attributes
 * and `props`. A prop set in `props` wins over its attribute.
 */
export interface ClerkSwitcherElement extends HTMLElement {
  props: MountableComponents['Switcher'];
}

export function createSwitcherElement(): CustomElementConstructor {
  return class extends HTMLElement implements ClerkSwitcherElement {
    static readonly observedAttributes = switcherAttributes;

    #props: MountableComponents['Switcher'] = {};
    #handle: MountHandle<MountableComponents['Switcher']> | undefined;
    #unsubscribe: (() => void) | undefined;

    get props(): MountableComponents['Switcher'] {
      return this.#props;
    }

    set props(props: MountableComponents['Switcher']) {
      this.#props = props;
      this.#handle?.update(this.#resolvedProps());
    }

    attributeChangedCallback(): void {
      this.#handle?.update(this.#resolvedProps());
    }

    connectedCallback(): void {
      this.style.display = 'contents';
      upgradeProperty(this, 'props');
      let answered = false;
      this.dispatchEvent(
        new UIRootRequestEvent((root, unsubscribe) => {
          answered = true;
          this.#unsubscribe = unsubscribe;
          this.#attach(root);
        }),
      );
      if (!answered) {
        throw new Error('<clerk-switcher> must be inside <clerk-ui-provider>.');
      }
    }

    disconnectedCallback(): void {
      this.#unsubscribe?.();
      this.#unsubscribe = undefined;
      this.#attach(null);
    }

    #attach(root: UIRoot | null) {
      this.#handle?.unmount();
      this.#handle = root?.mount(this, 'Switcher', this.#resolvedProps());
    }

    #resolvedProps() {
      return toSwitcherProps(name => this.getAttribute(name), this.#props);
    }
  };
}
