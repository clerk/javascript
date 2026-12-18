'use client';

import { TaskResetPassword } from '@clerk/mosaic/features/task-reset-password/task-reset-password';
import { MosaicProvider } from '@clerk/mosaic/mosaic-provider';
import { useSession } from '@clerk/nextjs';
import Link from 'next/link';
import { useState } from 'react';

import { LivePageHeader } from '../../../live-page-header';

export default function TaskResetPasswordLivePage() {
  const { isLoaded, session } = useSession();
  const onTask = session?.currentTask?.key === 'reset-password';
  const [started, setStarted] = useState(false);
  if (onTask && !started) {
    setStarted(true);
  }

  return (
    <MosaicProvider>
      <div className='mx-auto flex w-full max-w-3xl flex-col gap-6 p-3 sm:p-8'>
        <LivePageHeader title='Task: reset password'>
          Resolves the signed-in session&apos;s real <code className='font-mono text-xs'>reset-password</code> task. The
          user needs a compromised password, marked in the Clerk Dashboard, and a fresh sign-in.
        </LivePageHeader>
        {isLoaded && !session ? (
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
        {isLoaded && session && !started ? (
          <p className='rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm'>
            This session has no <code className='font-mono text-xs'>reset-password</code> task. Mark the user&apos;s
            password as compromised in the Clerk Dashboard, then sign in again.
          </p>
        ) : null}
        {started ? (
          <div className='flex justify-center'>
            <TaskResetPassword
              redirectUrlComplete='/live'
              fallback={<p className='text-muted-foreground text-sm'>Loading…</p>}
            />
          </div>
        ) : null}
      </div>
    </MosaicProvider>
  );
}
