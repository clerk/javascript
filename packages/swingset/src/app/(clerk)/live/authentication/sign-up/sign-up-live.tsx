'use client';

import { SignUp } from '@clerk/mosaic/features/sign-up';
import { MosaicProvider } from '@clerk/mosaic/mosaic-provider';
import type { RoutingOptions } from '@clerk/mosaic/routing/router-adapter';

import { nextRouterAdapter } from '@/lib/mosaic-next-router-adapter';

const routing: RoutingOptions = { adapter: nextRouterAdapter };

export function SignUpLive() {
  return (
    <MosaicProvider routing={routing}>
      <SignUp
        routing='path'
        path='/live/authentication/sign-up'
      />
    </MosaicProvider>
  );
}
