'use client';

import { Icon } from '@clerk/mosaic/components/icon';
import { UserProfile } from '@clerk/mosaic/features/user-profile/user-profile';
import { Bolt } from '@clerk/mosaic/icons/glyphs/bolt';
import { MosaicProvider } from '@clerk/mosaic/mosaic-provider';
import type { RoutingOptions } from '@clerk/mosaic/routing/router-adapter';
import type { RoutingMode } from '@clerk/mosaic/routing/use-mosaic-location';
import { useUser } from '@clerk/nextjs';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { AddressBar } from '@/components/address-bar';
import { buttonVariants } from '@/components/ui/button';
import { nextRouterAdapter } from '@/lib/mosaic-next-router-adapter';

import { LivePageHeader } from '../../../../live-page-header';

const pagePath = '/live/user-profile/user-profile';
const modes: RoutingMode[] = ['virtual', 'path', 'hash', 'query'];
const routing: RoutingOptions = { adapter: nextRouterAdapter };

function toMode(value: string | null): RoutingMode {
  return modes.find(mode => mode === value) ?? 'virtual';
}

export default function UserProfileLivePage() {
  const { isLoaded, isSignedIn } = useUser();
  const mode = toMode(useSearchParams().get('mode'));

  return (
    <MosaicProvider routing={routing}>
      <div className='mx-auto flex w-full max-w-5xl flex-col gap-6 p-3 sm:p-8'>
        <LivePageHeader title='User profile'>
          The connected user profile, with the account, security, and API keys pages for the signed-in account. Pick
          where it keeps the open page: in memory, in the pathname, in the hash, or in the query string.
        </LivePageHeader>
        {isLoaded && !isSignedIn ? (
          <p className='text-muted-foreground text-sm'>
            <Link
              href='/sign-in'
              className='text-foreground underline underline-offset-4'
            >
              Sign in
            </Link>{' '}
            to use the live harness.
          </p>
        ) : null}
        <div className='flex flex-col gap-2'>
          <nav
            aria-label='Routing'
            className='flex flex-wrap gap-1'
          >
            {modes.map(option => (
              <Link
                key={option}
                href={`${pagePath}?mode=${option}`}
                aria-current={option === mode ? 'page' : undefined}
                className={buttonVariants({ variant: option === mode ? 'secondary' : 'ghost', size: 'sm' })}
              >
                {option}
              </Link>
            ))}
          </nav>
          <AddressBar />
        </div>
        <UserProfile
          key={mode}
          routing={mode}
          path={mode === 'path' ? pagePath : undefined}
          showSearch
          fallback={<p className='text-muted-foreground text-sm'>Loading…</p>}
          customPages={[
            {
              path: 'usage',
              label: 'Usage',
              icon: (
                <Icon
                  glyph={Bolt}
                  size='sm'
                />
              ),
              keywords: ['quota'],
              search: [
                { id: 'rate-limits', label: 'Rate limits', keywords: ['throttle', 'requests'] },
                { id: 'seats', label: 'Seats', keywords: ['members'] },
              ],
              content: <UsagePage />,
            },
          ]}
        />
      </div>
    </MosaicProvider>
  );
}

function UsagePage() {
  return (
    <div className='flex flex-col gap-6'>
      <UserProfile.SearchTarget
        id='rate-limits'
        render={<section className='flex flex-col gap-1 rounded-lg border p-4' />}
      >
        <h3 className='font-semibold'>Rate limits</h3>
        <p className='text-muted-foreground text-sm'>1,000 requests per minute.</p>
      </UserProfile.SearchTarget>
      <UserProfile.SearchTarget
        id='seats'
        render={<section className='flex flex-col gap-1 rounded-lg border p-4' />}
      >
        <h3 className='font-semibold'>Seats</h3>
        <p className='text-muted-foreground text-sm'>4 of 10 seats used.</p>
      </UserProfile.SearchTarget>
    </div>
  );
}
