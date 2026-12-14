import type { MountTarget } from './root/root';

const uiRoot = Symbol('clerk-ui-root');

export type RootListener = (root: MountTarget | null, unsubscribe: () => void) => void;

export class UIRootRequestEvent extends Event {
  readonly subscribe = true;

  constructor(
    readonly callback: RootListener,
    readonly context: typeof uiRoot = uiRoot,
  ) {
    super('context-request', { bubbles: true, composed: true });
  }
}

export function isUIRootRequest(event: Event): event is UIRootRequestEvent {
  return event instanceof UIRootRequestEvent && event.context === uiRoot;
}

export function upgradeProperty<Element extends HTMLElement>(element: Element, property: keyof Element & string) {
  if (!Object.hasOwn(element, property)) {
    return;
  }
  const value = element[property];
  Reflect.deleteProperty(element, property);
  element[property] = value;
}

export function displayAsContents(element: HTMLElement) {
  const style = document.createElement('style');
  style.textContent = ':host { display: contents; } :host([hidden]) { display: none; }';
  element.attachShadow({ mode: 'open' }).append(style, document.createElement('slot'));
}
