import type { Clerk } from '@clerk/shared/types';

import type { RootListener } from '../context';
import { displayAsContents, isUIRootRequest, upgradeProperty } from '../context';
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
    readonly #listeners = new Map<RootListener, () => void>();

    constructor() {
      super();
      displayAsContents(this);
      this.addEventListener('context-request', event => {
        if (!isUIRootRequest(event)) {
          return;
        }
        event.stopImmediatePropagation();
        const unsubscribe = this.#listeners.get(event.callback) ?? (() => this.#listeners.delete(event.callback));
        this.#listeners.set(event.callback, unsubscribe);
        event.callback(this.#root, unsubscribe);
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
      upgradeProperty(this, 'clerk');
      upgradeProperty(this, 'options');
      this.#start();
    }

    connectedMoveCallback(): void {}

    disconnectedCallback(): void {
      queueMicrotask(() => {
        if (this.isConnected) {
          return;
        }
        const root = this.#root;
        this.#publish(null);
        root?.destroy();
      });
    }

    #start() {
      if (this.#clerk && this.isConnected && !this.#root) {
        this.#publish(createUIRoot({ clerk: this.#clerk, ...this.#options }));
      }
    }

    #publish(root: UIRoot | null) {
      this.#root = root;
      this.#listeners.forEach((unsubscribe, listener) => listener(root, unsubscribe));
    }
  };
}
