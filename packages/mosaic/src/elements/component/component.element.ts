import type { RootListener } from '../context';
import { displayAsContents, UIRootRequestEvent, upgradeProperty } from '../context';
import type { ElementDefinition, ElementProps } from '../definition';
import { attributesOf, readProps } from '../definition';
import type { ComponentName, MountHandle, MountTarget } from '../root/root';

/** A Clerk component element: renders its component inside the nearest `<clerk-ui-provider>`. A prop set in `props` wins over its attribute. */
export interface ClerkComponentElement<Name extends ComponentName> extends HTMLElement {
  props: ElementProps<Name>;
}

export function createComponentElement<Name extends ComponentName>(
  definition: ElementDefinition<Name>,
): CustomElementConstructor {
  return class extends HTMLElement {
    static readonly observedAttributes = attributesOf(definition.props);

    #props: object = {};
    #root: MountTarget | null = null;
    #handle: MountHandle | undefined;
    #unsubscribe: (() => void) | undefined;
    #answered = false;

    constructor() {
      super();
      displayAsContents(this);
    }

    readonly #onRoot: RootListener = (root, unsubscribe) => {
      this.#answered = true;
      if (unsubscribe !== this.#unsubscribe) {
        this.#unsubscribe?.();
        this.#unsubscribe = unsubscribe;
      }
      if (root === null || this.isConnected) {
        this.#attach(root);
      }
    };

    get props(): object {
      return this.#props;
    }

    set props(props: object) {
      this.#props = props;
      this.#handle?.update(this.#resolvedProps());
    }

    attributeChangedCallback(): void {
      this.#handle?.update(this.#resolvedProps());
    }

    connectedCallback(): void {
      upgradeProperty(this, 'props');
      this.#request();
    }

    connectedMoveCallback(): void {
      this.#request();
    }

    disconnectedCallback(): void {
      queueMicrotask(() => {
        if (this.isConnected) {
          return;
        }
        this.#unsubscribe?.();
        this.#unsubscribe = undefined;
        this.#attach(null);
      });
    }

    #request() {
      this.#answered = false;
      this.dispatchEvent(new UIRootRequestEvent(this.#onRoot));
      if (this.#answered) {
        return;
      }
      if (this.parentElement?.closest('clerk-ui-provider')) {
        throw new Error(
          `<${this.localName}> is inside a <clerk-ui-provider> from another copy of @clerk/mosaic. Load one copy on the page.`,
        );
      }
      throw new Error(`<${this.localName}> must be inside <clerk-ui-provider>.`);
    }

    #attach(root: MountTarget | null) {
      if (root === this.#root) {
        return;
      }
      this.#handle?.unmount();
      this.#root = root;
      this.#handle = root?.mount(this, definition, this.#resolvedProps());
    }

    #resolvedProps() {
      return readProps(definition.props, name => this.getAttribute(name), this.#props);
    }
  };
}
