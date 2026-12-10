'use client';

import type { RoutingMode } from '@clerk/mosaic/routing/use-mosaic-location';
import Link from 'next/link';

import { buttonVariants } from '@/components/ui/button';

/**
 * One component's segment, as the host would write it: the component's `routingKey`, none for the
 * page's default slot, and its parts. A modal's key is its id.
 */
export interface HostSegment {
  key?: string;
  parts: string;
}

/**
 * The URL a host would link to for these segments in this mode, in the shape Mosaic reads: the
 * pathname under the page in path mode, `?route=/step` and `?key=/step` in query mode, and in hash
 * and virtual mode the hash, `#/step` for the default slot and `key=/step` for the others. Virtual
 * mode takes its routes out of the hash as the page loads and hands them to their components.
 */
export function hostUrl({
  mode,
  pagePath,
  segments,
  query = {},
}: {
  mode: RoutingMode;
  pagePath: string;
  segments: readonly HostSegment[];
  query?: Record<string, string>;
}): string {
  const search = new URLSearchParams({ mode, ...query }).toString();
  const value = (parts: string) => `/${parts}`;
  const defaultParts = segments.find(segment => segment.key === undefined)?.parts;
  const keyed = segments.flatMap(({ key, parts }) => (key === undefined ? [] : [`${key}=${value(parts)}`]));
  switch (mode) {
    case 'path': {
      const pathname = defaultParts ? `${pagePath}/${defaultParts}` : pagePath;
      return `${pathname}?${search}`;
    }
    case 'query': {
      const pairs = [...(defaultParts ? [`route=${value(defaultParts)}`] : []), ...keyed];
      return `${pagePath}?${[search, ...pairs].join('&')}`;
    }
    case 'hash':
    case 'virtual': {
      const path = defaultParts ? value(defaultParts) : undefined;
      const pairs = keyed.join('&');
      const hash = path === undefined ? pairs : pairs === '' ? path : `${path}?${pairs}`;
      return `${pagePath}?${search}#${hash}`;
    }
  }
}

export function HostLinks({ links }: { links: readonly { label: string; href: string | undefined }[] }) {
  const shown = links.filter((link): link is { label: string; href: string } => link.href !== undefined);
  if (shown.length === 0) {
    return null;
  }
  return (
    <div className='flex flex-wrap items-center gap-2'>
      <span className='text-muted-foreground text-sm'>Links from the host:</span>
      {shown.map(({ label, href }) => (
        <Link
          key={href}
          href={href}
          title={href}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          {label}
        </Link>
      ))}
    </div>
  );
}
