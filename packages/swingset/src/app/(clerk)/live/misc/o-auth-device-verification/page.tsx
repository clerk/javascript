'use client';

import { OAuthDeviceVerification } from '@clerk/mosaic/features/oauth-device-verification/oauth-device-verification';
import { MosaicProvider } from '@clerk/mosaic/mosaic-provider';
import { useUser } from '@clerk/nextjs';
import Link from 'next/link';

import { LivePageHeader } from '../../../live-page-header';

export default function OAuthDeviceVerificationLivePage() {
  const { isLoaded, isSignedIn } = useUser();

  return (
    <MosaicProvider>
      <div className='mx-auto flex w-full max-w-3xl flex-col gap-6 p-3 sm:p-8'>
        <LivePageHeader title='OAuthDeviceVerification'>
          Approves or denies a real device authorization request. Start one with a POST to the instance&apos;s{' '}
          <code className='font-mono text-xs'>/oauth/device_authorization</code> with an OAuth application&apos;s{' '}
          <code className='font-mono text-xs'>client_id</code>, then open this page with{' '}
          <code className='font-mono text-xs'>?user_code=</code> or type the code.
        </LivePageHeader>
        {isLoaded && !isSignedIn ? (
          <p className='text-muted-foreground text-sm'>
            <Link
              href='/sign-in'
              className='text-foreground underline underline-offset-4'
            >
              Sign in
            </Link>{' '}
            to approve a device. Signed out, the component renders nothing.
          </p>
        ) : null}
        <div className='flex justify-center'>
          <OAuthDeviceVerification fallback={<p className='text-muted-foreground text-sm'>Loading…</p>} />
        </div>
      </div>
    </MosaicProvider>
  );
}
