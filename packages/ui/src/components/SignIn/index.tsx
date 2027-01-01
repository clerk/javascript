import { useClerk } from '@clerk/shared/react';
import type { SignInModalProps, SignInProps } from '@clerk/shared/types';
import React from 'react';

import { SignUpEmailLinkFlowComplete } from '@/common/EmailLinkCompleteFlowCard';
import {
  SignInContext,
  SignUpContext,
  useSignInContext,
  useSignUpContext,
  withCoreSessionSwitchGuard,
} from '@/contexts';
import { Flow } from '@/customizables';
import { useFetch } from '@/hooks';
import { usePreloadTasks } from '@/hooks/usePreloadTasks';
import type { WithInternalRouting } from '@/internal';
import { SessionTasks as LazySessionTasks } from '@/lazyModules/components';
import { Route, Switch, VIRTUAL_ROUTER_BASE_PATH } from '@/router';
import type { SignUpCtx } from '@/types';
import { SignInFactorOneSolanaWalletsCard } from '@/ui/components/SignIn/SignInFactorOneSolanaWalletsCard';
import { normalizeRoutingOptions } from '@/utils/normalizeRoutingOptions';

import { buildCombinedFlowOAuthCallbackParams, buildSignInOAuthCallbackParams } from './buildOAuthCallbackParams';
import { isChatGPTSIWCAccountChoicePending, isChatGPTSIWCAccountMismatch } from './chatGPTSIWC';
import {
  LazySignUpContinue,
  LazySignUpEnterpriseConnections,
  LazySignUpProtectCheck,
  LazySignUpSSOCallback,
  LazySignUpStart,
  LazySignUpVerifyEmail,
  LazySignUpVerifyPhone,
  preloadSignUp,
} from './lazy-sign-up';
import { ResetPassword } from './ResetPassword';
import { ResetPasswordSuccess } from './ResetPasswordSuccess';
import { SignInAccountSwitcher, SignInAccountSwitcherForChatGPTSIWC } from './SignInAccountSwitcher';
import { SignInClientTrust } from './SignInClientTrust';
import { SignInEmailLinkVerify } from './SignInEmailLinkVerify';
import { SignInFactorOne } from './SignInFactorOne';
import { SignInFactorTwo } from './SignInFactorTwo';
import { SignInProtectCheck } from './SignInProtectCheck';
import { SignInSSOCallback } from './SignInSSOCallback';
import { SignInStart } from './SignInStart';

function RedirectToSignIn() {
  const clerk = useClerk();
  React.useEffect(() => {
    void clerk.redirectToSignIn();
  }, [clerk]);
  return null;
}

function SignInRoutes(): JSX.Element {
  const signInContext = useSignInContext();
  const signUpContext = useSignUpContext();
  // After an OAuth redirect, record a pending ChatGPT account choice before resuming the authorization.
  const siwcCallbackParams = isChatGPTSIWCAccountChoicePending(signInContext.queryParams)
    ? { __internal_navigateOnSetActive: signInContext.navigateOnSetActive }
    : {};

  return (
    <Flow.Root flow='signIn'>
      <Switch>
        {/* No canActivate guard here. `!!signIn.protectCheck` flips to false the
            instant the check resolves (submitProtectCheck clears protectCheck),
            which would unmount this card mid-navigation and blank the route
            (RouteGuard renders null + navigateToFlowStart). The card owns its
            own routing — it navigates to the next step on resolution. */}
        <Route path='protect-check'>
          <SignInProtectCheck />
        </Route>
        <Route path='factor-one'>
          <SignInFactorOne />
        </Route>
        <Route path='factor-two'>
          <SignInFactorTwo />
        </Route>
        <Route path='client-trust'>
          <SignInClientTrust />
        </Route>
        <Route path='reset-password'>
          <ResetPassword />
        </Route>
        <Route path='reset-password-success'>
          <ResetPasswordSuccess />
        </Route>
        <Route path='sso-callback'>
          <SignInSSOCallback
            {...buildSignInOAuthCallbackParams(signInContext)}
            {...siwcCallbackParams}
          />
        </Route>
        <Route path='choose'>
          <SignInAccountSwitcher />
        </Route>
        <Route path='choose-wallet'>
          <SignInFactorOneSolanaWalletsCard />
        </Route>
        <Route path='verify'>
          <SignInEmailLinkVerify />
        </Route>

        {signInContext.isCombinedFlow && (
          <Route path='create'>
            {/* No canActivate guard — same resolution race as the sign-in
                protect-check route above; the card owns its own routing. */}
            <Route path='protect-check'>
              <LazySignUpProtectCheck oauthCallbackParams={buildCombinedFlowOAuthCallbackParams(signUpContext)} />
            </Route>
            <Route
              path='verify-email-address'
              canActivate={clerk => !!clerk.client.signUp.emailAddress}
            >
              <LazySignUpVerifyEmail />
            </Route>
            <Route
              path='verify-phone-number'
              canActivate={clerk => !!clerk.client.signUp.phoneNumber}
            >
              <LazySignUpVerifyPhone />
            </Route>
            <Route path='sso-callback'>
              <LazySignUpSSOCallback
                {...buildCombinedFlowOAuthCallbackParams(signUpContext)}
                {...siwcCallbackParams}
              />
            </Route>
            <Route path='verify'>
              <SignUpEmailLinkFlowComplete
                redirectUrlComplete={signUpContext.afterSignUpUrl}
                ssoCallbackUrl={signUpContext.ssoCallbackUrl}
                oidcPrompt={signUpContext.oidcPrompt}
                verifyEmailPath='../verify-email-address'
                verifyPhonePath='../verify-phone-number'
                continuePath='../continue'
              />
            </Route>
            <Route path='continue'>
              {/* No canActivate guard — same resolution race as the sign-in
                  protect-check route; the card owns its own routing. */}
              <Route path='protect-check'>
                {/* Under `create/continue`, the continue index is `..`, not `../continue`. */}
                <LazySignUpProtectCheck
                  continuePath='..'
                  startPath='../..'
                />
              </Route>
              <Route
                path='verify-email-address'
                canActivate={clerk => !!clerk.client.signUp.emailAddress}
              >
                <LazySignUpVerifyEmail />
              </Route>
              <Route
                path='verify-phone-number'
                canActivate={clerk => !!clerk.client.signUp.phoneNumber}
              >
                <LazySignUpVerifyPhone />
              </Route>
              <Route index>
                <LazySignUpContinue />
              </Route>
            </Route>
            <Route path='tasks'>
              <LazySessionTasks redirectUrlComplete={signInContext.afterSignUpUrl} />
            </Route>
            <Route path='enterprise-connections'>
              <LazySignUpEnterpriseConnections />
            </Route>
            <Route index>
              <LazySignUpStart />
            </Route>
          </Route>
        )}
        <Route path='tasks'>
          <LazySessionTasks redirectUrlComplete={signInContext.afterSignInUrl} />
        </Route>
        <Route index>
          {isChatGPTSIWCAccountMismatch(signInContext.queryParams) ? (
            <SignInAccountSwitcherForChatGPTSIWC />
          ) : (
            <SignInStart />
          )}
        </Route>
        <Route>
          <RedirectToSignIn />
        </Route>
      </Switch>
    </Flow.Root>
  );
}

const usePreloadSignUp = (enabled = false) =>
  useFetch(enabled ? preloadSignUp : undefined, 'preloadComponent', { staleTime: Infinity });

function SignInRoot() {
  const signInContext = useSignInContext();
  const normalizedSignUpContext = {
    componentName: 'SignUp',
    emailLinkRedirectUrl: signInContext.emailLinkRedirectUrl,
    ssoCallbackUrl: signInContext.ssoCallbackUrl,
    oidcPrompt: signInContext.oidcPrompt,
    forceRedirectUrl: signInContext.signUpForceRedirectUrl,
    fallbackRedirectUrl: signInContext.signUpFallbackRedirectUrl,
    signInUrl: signInContext.signInUrl,
    unsafeMetadata: signInContext.unsafeMetadata,
    ...normalizeRoutingOptions({ routing: signInContext?.routing, path: signInContext?.path }),
  } as SignUpCtx;

  /**
   * Preload Sign Up when in Combined Flow.
   */
  usePreloadSignUp(signInContext.isCombinedFlow);

  usePreloadTasks();

  return (
    <SignUpContext.Provider value={normalizedSignUpContext}>
      <SignInRoutes />
    </SignUpContext.Provider>
  );
}

SignInRoutes.displayName = 'SignIn';

export const SignIn: React.ComponentType<SignInProps> = withCoreSessionSwitchGuard(SignInRoot);

const InternalSignIn: React.ComponentType<WithInternalRouting<SignInProps>> = withCoreSessionSwitchGuard(SignInRoot);

export const SignInModal = (props: SignInModalProps): JSX.Element => {
  const signInProps = {
    signUpUrl: `/${VIRTUAL_ROUTER_BASE_PATH}/sign-up`,
    waitlistUrl: `/${VIRTUAL_ROUTER_BASE_PATH}/waitlist`,
    ...props,
  };

  return (
    <Route path='sign-in'>
      <SignInContext.Provider
        value={{
          componentName: 'SignIn',
          ...signInProps,
          routing: 'virtual',
          mode: 'modal',
        }}
      >
        {/*TODO: Used by InvisibleRootBox, can we simplify? */}
        <div>
          <InternalSignIn
            {...signInProps}
            routing='virtual'
          />
        </div>
      </SignInContext.Provider>
    </Route>
  );
};
