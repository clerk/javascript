'use client';

import { Button } from '@clerk/mosaic/components/button';
import { SignIn, type SignInProps } from '@clerk/mosaic/features/sign-in';
import { MosaicProvider } from '@clerk/mosaic/mosaic-provider';
import type { RoutingOptions } from '@clerk/mosaic/routing/router-adapter';
import { useAuth, useClerk, useSignIn } from '@clerk/nextjs';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useState } from 'react';

import { AddressBar } from '@/components/address-bar';
import { buttonVariants } from '@/components/ui/button';
import { nextRouterAdapter } from '@/lib/mosaic-next-router-adapter';

import { LivePageHeader } from '../../../live-page-header';

const pagePath = '/live/authentication/sign-in';
type SignInRouting = NonNullable<SignInProps['routing']>;

const modes: SignInRouting[] = ['virtual', 'path'];
const signedInViews = ['message', 'form'] as const;
type SignedInView = (typeof signedInViews)[number];
const routing: RoutingOptions = { adapter: nextRouterAdapter };

function toMode(value: string | null): SignInRouting {
  return modes.find(mode => mode === value) ?? 'path';
}

function toSignedInView(value: string | null): SignedInView {
  return signedInViews.find(view => view === value) ?? 'message';
}

function hrefFor(mode: SignInRouting, signedInView: SignedInView): string {
  return signedInView === 'message' ? `${pagePath}?mode=${mode}` : `${pagePath}?mode=${mode}&signed-in=${signedInView}`;
}

export default function SignInLiveLayout({ children }: { children: ReactNode }) {
  const clerk = useClerk();
  const { isSignedIn } = useAuth();
  const { signIn } = useSignIn();
  const [demoKey, setDemoKey] = useState(0);
  const searchParams = useSearchParams();
  const mode = toMode(searchParams.get('mode'));
  const signedInView = toSignedInView(searchParams.get('signed-in'));

  return (
    <MosaicProvider routing={routing}>
      <div className='mx-auto flex w-full max-w-3xl flex-col gap-6 p-3 sm:p-8'>
        <div className='flex flex-col gap-4'>
          <LivePageHeader title='Sign in'>
            The connected sign-in flow, with an identifier and then a password or a code sent by email or SMS. Pick
            where it keeps the open step: in memory or in the pathname. Signing in uses a real user of the application,
            so sign out first, or pick form to see what a signed-in visitor gets.
          </LivePageHeader>
          <div className='flex flex-col gap-2'>
            <nav
              aria-label='Routing'
              className='flex flex-wrap gap-1'
            >
              {modes.map(option => (
                <Link
                  key={option}
                  href={hrefFor(option, signedInView)}
                  aria-current={option === mode ? 'page' : undefined}
                  className={buttonVariants({ variant: option === mode ? 'secondary' : 'ghost', size: 'sm' })}
                >
                  {option}
                </Link>
              ))}
            </nav>
            <nav
              aria-label='When signed in'
              className='flex flex-wrap items-center gap-1'
            >
              <span className='text-sm'>When signed in:</span>
              {signedInViews.map(option => (
                <Link
                  key={option}
                  href={hrefFor(mode, option)}
                  aria-current={option === signedInView ? 'page' : undefined}
                  className={buttonVariants({ variant: option === signedInView ? 'secondary' : 'ghost', size: 'sm' })}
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
                void signIn.reset().then(({ error }) => {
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
          {isSignedIn && signedInView === 'message' ? (
            <p className='text-sm'>You&apos;re signed in. Sign out to try the sign-in flow.</p>
          ) : (
            <SignIn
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
