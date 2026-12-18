import { windowNavigate } from '@clerk/shared/internal/clerk-js/windowNavigate';
import { useClerk } from '@clerk/shared/react';

export interface MosaicRouter {
  navigate: (to: string) => void | Promise<unknown>;
  windowNavigate: (to: URL | string) => void;
  getSearchParams: () => URLSearchParams;
}

/**
 * Host-agnostic navigation seam for Mosaic.
 *
 * Uses `clerk.navigate` for host routing, waiting for the next page where the
 * runtime allows it, and the window navigator for hard redirects. Models depend
 * on this hook rather than on Clerk internals, so a future clerk-js mount path
 * or a dedicated Mosaic router only has to change this one file.
 */
export function useMosaicRouter(): MosaicRouter {
  const clerk = useClerk();
  return {
    // Older `@clerk/react` versions don't have the awaitable one, and their `navigate` returns nothing to wait for.
    navigate: to => (clerk.__internal_awaitableNavigate ? clerk.__internal_awaitableNavigate(to) : clerk.navigate(to)),
    windowNavigate: to => {
      if (typeof clerk.__internal_windowNavigate === 'function') {
        clerk.__internal_windowNavigate(to);
      } else {
        // eslint-disable-next-line typescript/no-deprecated -- Older Clerk runtimes do not expose __internal_windowNavigate.
        windowNavigate(to);
      }
    },
    getSearchParams: () => new URLSearchParams(typeof window !== 'undefined' ? (window.location?.search ?? '') : ''),
  };
}
