import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GoesToVerifyOnMount, Owner, Page, shown, url } from './link-harness';

// The page settles once per module instance, so this file holds one first commit. It is a
// synchronous render outside `act`, whose effects are followed by the consumer's microtask with no
// commit in between; `act`, and a scheduler that runs the owners' registration in the same task,
// put a commit there, which restarts the consumer after the page has settled and hides the order.
describe('a write an owner makes in the first commit, which waits for the page to settle', () => {
  afterEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  });

  it('lands before the link consumer reads the URL, so the consumer puts no link back over it', async () => {
    window.history.replaceState(null, '', '/sign-up?l.organization=continue#/nowhere?x=1');
    const replaceState = vi.spyOn(window.history, 'replaceState');
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
    const container = document.body.appendChild(document.createElement('div'));
    const root = createRoot(container);

    flushSync(() =>
      root.render(
        <Page>
          <Owner routing='hash' />
          <Owner
            routing='virtual'
            path='/organization'
          >
            <GoesToVerifyOnMount />
          </Owner>
        </Page>,
      ),
    );
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(url()).toBe('/sign-up?x=1#.sign-up=');
    expect(replaceState).toHaveBeenCalledTimes(2);
    expect(shown('/sign-up')).toBe('start');
    expect(shown('/organization')).toBe('verify');
    root.unmount();
    container.remove();
  });
});
