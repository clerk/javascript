'use client';

import { GoogleOneTap } from '@clerk/mosaic/features/google-one-tap/google-one-tap';
import { MosaicProvider } from '@clerk/mosaic/mosaic-provider';
import { useSession } from '@clerk/nextjs';

import { LivePageHeader } from '../../../live-page-header';

export default function GoogleOneTapLivePage() {
  const { isLoaded, session } = useSession();

  return (
    <MosaicProvider>
      <div className='mx-auto flex w-full max-w-3xl flex-col gap-6 p-3 sm:p-8'>
        <LivePageHeader title='Google One Tap'>
          Shows Google&apos;s One Tap prompt to a signed-out visitor. The application needs Google with custom
          credentials and a One Tap client ID that allows this origin.
        </LivePageHeader>
        {isLoaded && session ? (
          <p className='rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm'>
            One Tap shows nothing to a signed-in user. Sign out to see the prompt.
          </p>
        ) : null}
        <GoogleOneTap />
      </div>
    </MosaicProvider>
  );
}
