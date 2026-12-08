'use client';

import { OrganizationProfileAccessPanel } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/organization-profile-access-panel';
import { MosaicProvider } from '@clerk/mosaic/mosaic-provider';
import { useOrganization, useUser } from '@clerk/nextjs';
import Link from 'next/link';

import { LivePageHeader } from '../../../live-page-header';

export default function OrganizationAccessLivePage() {
  const { isLoaded, isSignedIn } = useUser();
  const { organization } = useOrganization();

  return (
    <MosaicProvider>
      <div className='mx-auto flex w-full max-w-3xl flex-col gap-6 p-3 sm:p-8'>
        <LivePageHeader title='Organization access'>
          The organization profile Access panel, reading active and draft access policies, enterprise SSO connections,
          and Directory Sync connections for the active organization. It shows for a member with{' '}
          <code>org:sys_domains:read</code> or self-serve enterprise connection management permissions, and renders
          nothing otherwise.
        </LivePageHeader>
        {!isLoaded ? <p className='text-muted-foreground text-sm'>Loading…</p> : null}
        {isLoaded && !isSignedIn ? (
          <p className='text-muted-foreground text-sm'>
            <Link
              href='/sign-in'
              className='text-foreground underline underline-offset-4'
            >
              Sign in
            </Link>{' '}
            and pick an active organization.
          </p>
        ) : null}
        {isLoaded && isSignedIn && !organization ? (
          <p className='text-muted-foreground text-sm'>Pick an active organization to see its Access panel.</p>
        ) : null}
        {isLoaded && isSignedIn ? <OrganizationProfileAccessPanel /> : null}
      </div>
    </MosaicProvider>
  );
}
