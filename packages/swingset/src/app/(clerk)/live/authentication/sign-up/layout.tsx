import type { ReactNode } from 'react';

import { LivePageHeader } from '../../../live-page-header';
import { SignUpLive } from './sign-up-live';

export default function SignUpLiveLayout({ children }: { children: ReactNode }) {
  return (
    <div className='mx-auto flex w-full max-w-3xl flex-col gap-6 p-3 sm:p-8'>
      <LivePageHeader title='Sign up'>
        The connected sign-up flow. Signing up creates a real user in the application.
      </LivePageHeader>
      <div className='flex justify-center'>
        <SignUpLive />
      </div>
      {children}
    </div>
  );
}
