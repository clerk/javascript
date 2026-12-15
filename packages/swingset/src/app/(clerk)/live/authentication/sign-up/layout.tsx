'use client';

import { Button } from '@clerk/mosaic/components/button';
import { SignUp, type SignUpProps } from '@clerk/mosaic/features/sign-up';
import { MosaicProvider } from '@clerk/mosaic/mosaic-provider';
import type { RoutingOptions } from '@clerk/mosaic/routing/router-adapter';
import { useAuth, useClerk, useSignUp } from '@clerk/nextjs';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useState } from 'react';

import { AddressBar } from '@/components/address-bar';
import { buttonVariants } from '@/components/ui/button';
import { nextRouterAdapter } from '@/lib/mosaic-next-router-adapter';

import { LivePageHeader } from '../../../live-page-header';

const pagePath = '/live/authentication/sign-up';
type SignUpRouting = NonNullable<SignUpProps['routing']>;

const modes: SignUpRouting[] = ['virtual', 'path'];
const routing: RoutingOptions = { adapter: nextRouterAdapter };

function toMode(value: string | null): SignUpRouting {
  return modes.find(mode => mode === value) ?? 'path';
}

export default function SignUpLiveLayout({ children }: { children: ReactNode }) {
  const clerk = useClerk();
  const { isSignedIn } = useAuth();
  const { signUp } = useSignUp();
  const [demoKey, setDemoKey] = useState(0);
  const searchParams = useSearchParams();
  const mode = toMode(searchParams.get('mode'));
  const opensLinkResult = searchParams.has('__clerk_status');

  return (
    <MosaicProvider routing={routing}>
      <div className='mx-auto flex w-full max-w-3xl flex-col gap-6 p-3 sm:p-8'>
        <div className='flex flex-col gap-4'>
          <LivePageHeader title='Sign up'>
            The connected sign-up flow. Pick where it keeps the open step: in memory or in the pathname. Signing up
            creates a real user in the application, so sign out first.
          </LivePageHeader>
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
          <div className='flex flex-wrap items-center justify-end gap-4'>
            {isSignedIn ? (
              <Button
                variant='outline'
                onClick={() => void clerk.signOut()}
              >
                Sign out
              </Button>
            ) : null}
            <Button
              variant='outline'
              onClick={() =>
                void signUp.reset().then(({ error }) => {
                  if (!error) {
                    setDemoKey(key => key + 1);
                  }
                })
              }
            >
              Reset
            </Button>
          </div>
        </div>
        <div className='flex justify-center'>
          {isSignedIn && !opensLinkResult ? (
            <p className='text-sm'>You&apos;re signed in. Sign out to try the sign-up flow.</p>
          ) : (
            <SignUp
              key={`${mode}-${demoKey}`}
              routing={mode}
              path={mode === 'path' ? pagePath : undefined}
            />
          )}
        </div>
        {children}
      </div>
    </MosaicProvider>
  );
}
