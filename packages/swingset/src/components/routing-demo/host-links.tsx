'use client';

import type { RoutingMode } from '@clerk/mosaic/routing/use-mosaic-location';
import Link from 'next/link';

import { buttonVariants } from '@/components/ui/button';

/** One component's segment, as the host would write it: the base it routes under and the segment. */
export interface HostSegment {
  base: string;
  parts: string;
}

/**
 * The URL a host would link to for these segments in this mode, in the shape the codec reads:
 * the pathname under the page in path mode, one param per base in hash and query mode, and a
 * `__clerk_link` param per base in virtual mode, which Mosaic removes as the page loads and hands
 * to the owner of that base. The pathname holds one segment, so path mode takes the first.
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
  const search = new URLSearchParams({ mode, ...query });
  const key = (base: string) => base.replaceAll('/', '.');
  const pairs = (prefix: string) => segments.map(({ base, parts }) => `${prefix}${key(base)}=${parts}`);
  switch (mode) {
    case 'path': {
      const first = segments[0];
      const pathname = first && first.parts !== '' ? `${pagePath}/${first.parts}` : pagePath;
      return `${pathname}?${search}`;
    }
    case 'hash':
      return `${pagePath}?${search}#${pairs('').join('&')}`;
    case 'query':
      return `${pagePath}?${search}&${pairs('').join('&')}`;
    case 'virtual':
      return `${pagePath}?${search}&${pairs('__clerk_link').join('&')}`;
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
