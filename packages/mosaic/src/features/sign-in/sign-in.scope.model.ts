import type { EnvironmentResource, LoadedClerk, SignInFutureResource } from '@clerk/shared/types';

import type { MosaicRouter } from '../../hooks/use-mosaic-router';
import { save } from '../../utils/errors';
import type { SignInRedirects } from './sign-in.redirects';
import type { SignInResult } from './sign-in.types';

export interface SignInModelScope {
  clerk: LoadedClerk;
  environment: EnvironmentResource;
  signIn: SignInFutureResource;
  router: MosaicRouter;
  urls: SignInRedirects;
  supportEmail: string;
  result: SignInResult;
  next: (resource: SignInFutureResource) => SignInResult;
}

/** Runs a request that moves the sign-in on, with a request error on the field, and returns where the sign-in is now. */
export async function saved(
  { result }: SignInModelScope,
  run: () => Promise<SignInResult>,
  field: 'identifier' | 'password' | 'code',
): Promise<SignInResult> {
  let next = result;
  await save(async () => {
    next = await run();
  }, [field]);
  return next;
}
