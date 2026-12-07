import { afterEach } from 'vitest';
import { commands } from 'vitest/browser';

declare module 'vitest/browser' {
  interface BrowserCommands {
    parkPointer: () => Promise<void>;
  }
}

let pointerMoved = false;

window.addEventListener(
  'pointermove',
  event => {
    if (event.isTrusted) {
      pointerMoved = true;
    }
  },
  { capture: true },
);

afterEach(async () => {
  if (!pointerMoved) {
    return;
  }
  await commands.parkPointer();
  pointerMoved = false;
});
