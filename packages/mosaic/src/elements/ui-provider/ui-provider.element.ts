import type { Clerk } from '@clerk/shared/types';

import type { RootListener } from '../context';
import { isUIRootRequest, upgradeProperty } from '../context';
import type { UIProviderOptions, UIRoot } from '../root/root';
import { createUIRoot } from '../root/root';

/** `<clerk-ui-provider>`: owns one UI root for the Clerk elements inside it. */
export interface ClerkUIProviderElement extends HTMLElement {
  clerk: Clerk | undefined;
  options: UIProviderOptions;
}

export function createUIProviderElement(): CustomElementConstructor {
  return class extends HTMLElement implements ClerkUIProviderElement {
    #clerk: Clerk | undefined;
    #options: UIProviderOptions = {};
    #root: UIRoot | null = null;
    readonly #listeners = new Set<RootListener>();

    constructor() {
      super();
      this.addEventListener('context-request', event => {
        if (!isUIRootRequest(event)) {
          return;
        }
        event.stopPropagation();
        this.#listeners.add(event.callback);
        event.callback(this.#root, () => this.#listeners.delete(event.callback));
      });
    }

    get clerk(): Clerk | undefined {
      return this.#clerk;
    }

    set clerk(clerk: Clerk | undefined) {
      this.#clerk = clerk;
      this.#start();
    }

    get options(): UIProviderOptions {
      return this.#options;
    }

    set options(options: UIProviderOptions) {
      this.#options = options;
      this.#root?.update(options);
    }

    connectedCallback(): void {
      this.style.display = 'contents';
      upgradeProperty(this, 'clerk');
      upgradeProperty(this, 'options');
      this.#start();
    }

    disconnectedCallback(): void {
      const root = this.#root;
      this.#publish(null);
      root?.destroy();
    }

    #start() {
      if (this.#clerk && this.isConnected && !this.#root) {
        this.#publish(createUIRoot({ clerk: this.#clerk, ...this.#options }));
      }
    }

    #publish(root: UIRoot | null) {
      this.#root = root;
      this.#listeners.forEach(listener => listener(root, () => this.#listeners.delete(listener)));
    }
  };
}
