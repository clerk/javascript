'use client';

import { SignIn } from '@clerk/mosaic/features/sign-in';
import { MosaicProvider } from '@clerk/mosaic/mosaic-provider';
import type { RoutingOptions } from '@clerk/mosaic/routing/router-adapter';

import { nextRouterAdapter } from '@/lib/mosaic-next-router-adapter';

const routing: RoutingOptions = { adapter: nextRouterAdapter };

export function SignInLive() {
  return (
    <MosaicProvider routing={routing}>
      <SignIn
        routing='path'
        path='/live/authentication/sign-in'
      />
    </MosaicProvider>
  );
}
