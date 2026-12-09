import { RedirectUrls } from '@clerk/shared/internal/clerk-js/redirectUrls';
import type { LoadedClerk, SessionTask } from '@clerk/shared/types';

import type { MosaicRouter } from '../../hooks/use-mosaic-router';
import type { ReturnUrl } from '../../routing/use-router';
import { navigateAfter, taskUrlFor } from '../../utils/redirect';
import type { SignUpInstanceModel, SignUpNavigationModel } from './sign-up.model';
import type { SignUpReturnRoute, signUpRoutes, SignUpTaskKey } from './sign-up.routes';
import type { SignUpModelScope, SignUpUrls } from './sign-up.scope.model';

interface SignUpUrlSources {
  clerk: LoadedClerk;
  router: MosaicRouter;
  redirectParams: URLSearchParams;
  routeUrl: ReturnUrl<typeof signUpRoutes>;
}

export function signUpUrls({ clerk, router, redirectParams, routeUrl }: SignUpUrlSources): SignUpUrls {
  const returnUrl = redirectParams.get('redirect_url') ?? undefined;
  const signIn = () => clerk.buildSignInUrl(returnUrl ? { redirectUrl: returnUrl } : undefined);
  const taskInFlow = (task: SessionTask | undefined): SignUpTaskKey | undefined =>
    task?.key === 'choose-organization' && !clerk.__internal_getOption('taskUrls')?.[task.key] ? task.key : undefined;
  const taskUrl = (task: SessionTask) => taskUrlFor(clerk, task, signIn());

  const callback = (route: SignUpReturnRoute): string => {
    const returnParams = new RedirectUrls(
      {
        signInForceRedirectUrl: clerk.__internal_getOption('signInForceRedirectUrl'),
        signInFallbackRedirectUrl: clerk.__internal_getOption('signInFallbackRedirectUrl'),
        signUpForceRedirectUrl: clerk.__internal_getOption('signUpForceRedirectUrl'),
        signUpFallbackRedirectUrl: clerk.__internal_getOption('signUpFallbackRedirectUrl'),
        allowedRedirectOrigins: clerk.__internal_getOption('allowedRedirectOrigins'),
      },
      {},
      redirectParams,
    ).toSearchParams();
    return routeUrl(route, undefined, { query: returnParams });
  };

  return {
    afterSignUp: clerk.buildAfterSignUpUrl({ params: redirectParams }),
    afterSignIn: clerk.buildAfterSignInUrl({ params: redirectParams }),
    returnUrl,
    signIn,
    callback,
    task: taskUrl,
    taskInFlow,
    navigateAfter: (destination, { keepsTaskInFlow }) =>
      navigateAfter(router, destination, { taskUrl, keepsTask: task => keepsTaskInFlow && Boolean(taskInFlow(task)) }),
  };
}

function emailSupportFor(
  mode: SignUpInstanceModel['signUpMode'],
  address: string | undefined,
): (() => void) | undefined {
  if (mode !== 'restricted' || !address) {
    return undefined;
  }
  return () => window.location.assign(`mailto:${address}`);
}

export function signUpNavigation(
  { clerk, environment, session, router, urls }: SignUpModelScope,
  supportEmail: string | undefined,
): SignUpNavigationModel {
  const { mode } = environment.userSettings.signUp;
  return {
    goToSignIn: () => void router.navigate(urls.signIn()),
    goToAfterSignUp: () => {
      const task = session?.currentTask;
      void router.navigate(task ? urls.task(task) : urls.afterSignUp);
    },
    joinWaitlist:
      mode === 'waitlist'
        ? () =>
            void router.navigate(
              clerk.buildWaitlistUrl(urls.returnUrl ? { initialValues: { redirect_url: urls.returnUrl } } : undefined),
            )
        : undefined,
    emailSupport: emailSupportFor(mode, supportEmail),
  };
}
