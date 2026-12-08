import { isClerkAPIResponseError } from '@clerk/shared/error';
import { ERROR_CODES } from '@clerk/shared/internal/clerk-js/constants';
import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import { buildURL } from '@clerk/shared/internal/clerk-js/url';
import type {
  ClerkAPIError,
  SignInFutureResource,
  SignInStatus,
  SignUpEnterpriseConnectionResource,
} from '@clerk/shared/types';

import type { AuthProvider } from '../../blocks/auth';
import { save, SaveError, UNEXPECTED_ERROR } from '../../utils/errors';
import type {
  SignUpAttemptModel,
  SignUpCreateResult,
  SignUpEmailLinkResult,
  SignUpEmailLinkStatusResult,
  SignUpEnterpriseConnectionsResult,
  SignUpSignedInResult,
} from './sign-up.model';
import type { SignUpModelScope } from './sign-up.scope.model';
import { blockedBy, run } from './sign-up.scope.model';

const ENTERPRISE_CONNECTION_REQUIRED = 'enterprise_connection_id_is_required_with_multiple_connections';
const EMAIL_LINK_STATUSES: Partial<Record<string, SignUpEmailLinkStatusResult['status']>> = {
  expired: 'expired',
  client_mismatch: 'client-mismatch',
  transferable: 'transferable',
};
const SHOWN_RETURN_ERRORS: readonly string[] = [
  ERROR_CODES.NOT_ALLOWED_TO_SIGN_UP,
  ERROR_CODES.OAUTH_ACCESS_DENIED,
  ERROR_CODES.NOT_ALLOWED_ACCESS,
  ERROR_CODES.SAML_USER_ATTRIBUTE_MISSING,
  ERROR_CODES.OAUTH_EMAIL_DOMAIN_RESERVED_BY_SAML,
  ERROR_CODES.USER_LOCKED,
  ERROR_CODES.ENTERPRISE_SSO_USER_ATTRIBUTE_MISSING,
  ERROR_CODES.ENTERPRISE_SSO_EMAIL_ADDRESS_DOMAIN_MISMATCH,
  ERROR_CODES.ENTERPRISE_SSO_HOSTED_DOMAIN_MISMATCH,
  ERROR_CODES.SAML_EMAIL_ADDRESS_DOMAIN_MISMATCH,
  ERROR_CODES.ORGANIZATION_MEMBERSHIP_QUOTA_EXCEEDED_FOR_SSO,
  ERROR_CODES.CAPTCHA_INVALID,
  ERROR_CODES.FRAUD_DEVICE_BLOCKED,
  ERROR_CODES.FRAUD_ACTION_BLOCKED,
  ERROR_CODES.SIGNUP_RATE_LIMIT_EXCEEDED,
  ERROR_CODES.USER_BANNED,
  ERROR_CODES.USER_DEACTIVATED,
];

const TRANSFER_ROUTES: Partial<Record<SignInStatus, string>> = {
  needs_first_factor: '/factor-one',
  needs_second_factor: '/factor-two',
  needs_new_password: '/reset-password',
  needs_protect_check: '/protect-check',
};

function transferRoute(signIn: Pick<SignInFutureResource, 'status' | 'protectCheck'>): string {
  return signIn.protectCheck ? '/protect-check' : (TRANSFER_ROUTES[signIn.status] ?? '');
}

// One return per Clerk instance: a sign-up that remounts while a return is completing joins it instead of
// sending the transfer again, as clerk-js guards handleRedirectCallback with #redirectCallbackInFlight.
const returnsInFlight = new WeakMap<object, Promise<SignUpCreateResult | undefined>>();

function completeReturnOnce(
  clerk: object,
  complete: () => Promise<SignUpCreateResult | undefined>,
): Promise<SignUpCreateResult | undefined> {
  const running = returnsInFlight.get(clerk);
  if (running) {
    return running;
  }
  const started = complete().finally(() => returnsInFlight.delete(clerk));
  returnsInFlight.set(clerk, started);
  return started;
}

export async function completedSignIn(
  { router, urls }: Pick<SignUpModelScope, 'router' | 'urls'>,
  resource: SignInFutureResource,
  from: SignUpSignedInResult['from'],
): Promise<SignUpSignedInResult | undefined> {
  if (resource.status !== 'complete') {
    await router.navigate(buildURL({ base: urls.signIn(), hashPath: transferRoute(resource) }, { stringify: true }));
    return undefined;
  }
  return { type: 'signed_in', from, session: resource };
}

export function signUpAttempt(scope: SignUpModelScope, step: SignUpNextStep): SignUpAttemptModel {
  const { clerk, signUp, signIn, session, query, ticket, forgetTicket, unsafeMetadata, next, nextAfterReturn, urls } =
    scope;

  const enterpriseConnections = async (): Promise<AuthProvider[]> => {
    let listed: SignUpEnterpriseConnectionResource[] = [];
    await save(async () => {
      listed = (await clerk.client?.signUp.__experimental_getEnterpriseConnections()) ?? [];
    });
    return listed.map(({ id, name, logoPublicUrl }) => ({ id, name, iconUrl: logoPublicUrl || '' }));
  };

  const listEnterpriseConnections = async (): Promise<SignUpEnterpriseConnectionsResult> => {
    const connections = await enterpriseConnections();
    if (connections.length === 0) {
      throw new SaveError({ global: UNEXPECTED_ERROR });
    }
    return { type: 'enterprise_connections', connections };
  };

  const emailLinkResult = (): SignUpEmailLinkResult => {
    const { status, createdSessionId } = query.emailLink;
    if (status !== 'verified') {
      return { type: 'email_link_status', status: EMAIL_LINK_STATUSES[status ?? ''] ?? 'failed' };
    }
    if (createdSessionId) {
      return clerk.client?.sessions.some(({ id }) => id === createdSessionId)
        ? { type: 'session', sessionId: createdSessionId }
        : { type: 'email_link_status', status: 'signed-in' };
    }
    const returned = next(signUp);
    return returned.type === 'start' ? { type: 'email_link_status', status: 'signed-in-other-tab' } : returned;
  };

  const reportReturnError = async (failure: ClerkAPIError): Promise<SignUpCreateResult> => {
    forgetTicket();
    await run(() => signUp.reset());
    const blocked = blockedBy(failure);
    if (blocked) {
      return { type: 'blocked', details: blocked };
    }
    throw new SaveError({
      global: SHOWN_RETURN_ERRORS.includes(failure.code)
        ? { code: failure.code, message: failure.longMessage || failure.message }
        : UNEXPECTED_ERROR,
    });
  };

  return {
    id: signUp.id,
    step,
    hasReturnError: Boolean(signUp.verifications.externalAccount.error),
    ticket,
    redeemTicket: async () => {
      const { error } = await signUp.ticket({ ticket: ticket ?? '', unsafeMetadata });
      if (error) {
        const blocked = blockedBy(error);
        if (!blocked) {
          throw error;
        }
        return { result: { type: 'blocked', details: blocked }, emailAddress: '' };
      }
      return { result: next(signUp), emailAddress: signUp.emailAddress ?? '' };
    },
    forgetTicket,
    startEnterpriseSso: async connectionId => {
      const result = await signUp.sso({
        strategy: 'enterprise_sso',
        enterpriseConnectionId: connectionId,
        redirectCallbackUrl: urls.callback('ssoCallback'),
        redirectUrl: urls.afterSignUp,
      });
      const needsConnection =
        result.error !== null &&
        isClerkAPIResponseError(result.error) &&
        result.error.errors[0]?.code === ENTERPRISE_CONNECTION_REQUIRED;
      if (!connectionId && needsConnection) {
        const connections = await enterpriseConnections();
        if (connections.length > 0) {
          return { type: 'enterprise_connections', connections };
        }
      }
      await save(() => run(() => Promise.resolve(result)));
      if (!signUp.verifications.externalAccount.externalVerificationRedirectURL) {
        throw new SaveError({ global: UNEXPECTED_ERROR });
      }
      return undefined;
    },
    listEnterpriseConnections,
    completeReturn: () =>
      completeReturnOnce(clerk, async () => {
        const returned = nextAfterReturn(signUp);
        if (returned.type === 'protect') {
          return returned;
        }
        if (signUp.isTransferable) {
          await run(() => signIn.create({ transfer: true }));
          return completedSignIn(scope, signIn, 'return');
        }
        const existingSession = signUp.existingSession?.sessionId;
        if (existingSession) {
          return { type: 'signed_in', from: 'return', session: existingSession };
        }
        const failure = signUp.verifications.externalAccount.error;
        if (failure) {
          return reportReturnError(failure);
        }
        if (returned.type === 'start' && session?.currentTask && !urls.taskInFlow(session.currentTask)) {
          return { type: 'signed_in', from: 'return', session: session.id };
        }
        return returned.type === 'enterprise_sso' ? listEnterpriseConnections() : returned;
      }),
    // As legacy SignUpStart does.
    reportReturnError: async () => {
      const failure = signUp.verifications.externalAccount.error;
      return failure ? reportReturnError(failure) : undefined;
    },
    emailLinkResult,
    finalize: async created => {
      forgetTicket();
      const navigate = urls.navigateAfter(urls.afterSignUp, { keepsTaskInFlow: true });
      if (typeof created === 'string') {
        await clerk.setActive({ session: created, navigate });
        return;
      }
      await run(() => (created ?? signUp).finalize({ navigate }));
    },
    // As in legacy: a return opens a task under sign-up and lands after sign-in, and a wallet sends a task to sign-in and lands after sign-up.
    finalizeSignIn: async ({ from, session: signedIn }) => {
      const navigate =
        from === 'return'
          ? urls.navigateAfter(urls.afterSignIn, { keepsTaskInFlow: true })
          : urls.navigateAfter(urls.afterSignUp, { keepsTaskInFlow: false });
      if (typeof signedIn === 'string') {
        await clerk.setActive({ session: signedIn, navigate });
        return;
      }
      await run(() => signedIn.finalize({ navigate }));
    },
    reset: () => {
      forgetTicket();
      return run(() => signUp.reset());
    },
  };
}
