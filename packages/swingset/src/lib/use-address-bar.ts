import { usePathname, useSearchParams } from 'next/navigation';
import { useSyncExternalStore } from 'react';

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener('hashchange', onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener('hashchange', onChange);
  };
}

function readHash(): string {
  return window.location.hash;
}

function readNothing(): undefined {
  return undefined;
}

/**
 * The URL as the address bar shows it. The pathname and query come from the router, because it renders a navigation
 * before it writes the browser's history. The hash is read from the window.
 */
export function useAddressBar(): string | undefined {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const hash = useSyncExternalStore(subscribeToHash, readHash, readNothing);
  return hash === undefined ? undefined : `${pathname}${search ? `?${search}` : ''}${hash}`;
}
