import type { ReactNode } from 'react';

import { LivePageHeader } from '../../../live-page-header';
import { SignInLive } from './sign-in-live';

export default function SignInLiveLayout({ children }: { children: ReactNode }) {
  return (
    <div className='mx-auto flex w-full max-w-3xl flex-col gap-6 p-3 sm:p-8'>
      <LivePageHeader title='Sign in'>
        The connected sign-in flow, with an identifier and then a password or a code sent by email or SMS. Signing in
        uses a real user of the application.
      </LivePageHeader>
      <div className='flex justify-center'>
        <SignInLive />
      </div>
      {children}
    </div>
  );
}
