import type { ClerkError } from '@clerk/shared/error';
import { isClerkAPIResponseError } from '@clerk/shared/error';
import { actionBlockedDetailsFrom } from '@clerk/shared/internal/clerk-js/actionBlocked';
import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import type {
  ClerkAPIError,
  EnvironmentResource,
  LoadedClerk,
  SessionTask,
  SetActiveNavigate,
  SignedInSessionResource,
  SignInFutureResource,
  SignUpFutureResource,
} from '@clerk/shared/types';

import type { AuthActionBlockedDetails } from '../../blocks/auth';
import type { MosaicRouter } from '../../hooks/use-mosaic-router';
import type { SignUpArrivalQuery } from './sign-up.arrival';
import type { SignUpReturnRoute, SignUpTaskKey } from './sign-up.routes';

export interface SignUpUrls {
  afterSignUp: string;
  afterSignIn: string;
  /** The `redirect_url` the page carries, which the sign-in and waitlist links take along. */
  returnUrl: string | undefined;
  signIn: () => string;
  callback: (route: SignUpReturnRoute) => string;
  task: (task: SessionTask) => string;
  taskInFlow: (task: SessionTask | undefined) => SignUpTaskKey | undefined;
  navigateAfter: (destination: string, options: { keepsTaskInFlow: boolean }) => SetActiveNavigate;
}

/** What the builders of the sign-up model share: the Clerk resources of one render and what the hook derives from them. */
export interface SignUpModelScope {
  clerk: LoadedClerk;
  environment: EnvironmentResource;
  signUp: SignUpFutureResource;
  signIn: SignInFutureResource;
  session: SignedInSessionResource | null | undefined;
  router: MosaicRouter;
  query: SignUpArrivalQuery;
  ticket: string | undefined;
  forgetTicket: () => void;
  unsafeMetadata: SignUpUnsafeMetadata | undefined;
  next: (resource: SignUpFutureResource) => SignUpNextStep;
  nextAfterReturn: (resource: SignUpFutureResource) => SignUpNextStep;
  urls: SignUpUrls;
}

export function blockedBy(error: ClerkError | ClerkAPIError | null): AuthActionBlockedDetails | undefined {
  const blocked = actionBlockedDetailsFrom(error && isClerkAPIResponseError(error) ? error.errors[0] : error);
  if (!blocked) {
    return undefined;
  }
  const { title, description, linkUrl, linkText, traceId } = blocked;
  return { title, description, linkUrl, linkText, traceId };
}

export async function run(call: () => Promise<{ error: ClerkError | null }>): Promise<void> {
  const { error } = await call();
  if (error) {
    throw error;
  }
}
