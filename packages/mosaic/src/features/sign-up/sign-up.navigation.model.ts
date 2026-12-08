import { getTaskEndpoint } from '@clerk/shared/internal/clerk-js/sessionTasks';
import { buildURL } from '@clerk/shared/internal/clerk-js/url';
import type { DisplayConfigResource, LoadedClerk, SessionTask } from '@clerk/shared/types';

import type { MosaicRouter } from '../../hooks/use-mosaic-router';
import type { ReturnUrl } from '../../routing/use-router';
import { navigateAfter } from '../../utils/redirect';
import type { SignUpInstanceModel, SignUpNavigationModel } from './sign-up.model';
import { type SignUpRedirectProps, signUpRedirects } from './sign-up.redirects';
import type { SignUpReturnRoute, signUpRoutes, SignUpTaskKey } from './sign-up.routes';
import type { SignUpModelScope, SignUpUrls } from './sign-up.scope.model';

interface SignUpUrlSources {
  clerk: LoadedClerk;
  router: MosaicRouter;
  redirectParams: URLSearchParams;
  routeUrl: ReturnUrl<typeof signUpRoutes>;
  displayConfig: DisplayConfigResource;
  redirectProps: SignUpRedirectProps;
}

export function signUpUrls({
  clerk,
  router,
  redirectParams,
  routeUrl,
  displayConfig,
  redirectProps,
}: SignUpUrlSources): SignUpUrls {
  const { afterSignUpUrl, afterSignInUrl, signInUrl, taskSignInUrl, waitlistUrl, returnParams } = signUpRedirects(
    clerk,
    redirectProps,
    redirectParams,
    displayConfig,
  );
  const taskInFlow = (task: SessionTask | undefined): SignUpTaskKey | undefined =>
    task?.key === 'choose-organization' && !clerk.__internal_getOption('taskUrls')?.[task.key] ? task.key : undefined;
  const taskUrl = (task: SessionTask, destination: string) =>
    clerk.__internal_getOption('taskUrls')?.[task.key] ??
    buildURL(
      {
        base: taskSignInUrl,
        hashPath: getTaskEndpoint(task),
        hashSearchParams: { sign_in_force_redirect_url: destination },
      },
      { stringify: true },
    );

  const callback = (route: SignUpReturnRoute): string => routeUrl(route, undefined, { query: returnParams });

  return {
    afterSignUp: afterSignUpUrl,
    afterSignIn: afterSignInUrl,
    signIn: signInUrl,
    waitlist: waitlistUrl,
    callback,
    task: taskUrl,
    taskInFlow,
    navigateAfter: (destination, { keepsTaskInFlow }) =>
      navigateAfter(router, destination, {
        taskUrl: task => taskUrl(task, destination),
        keepsTask: task => keepsTaskInFlow && Boolean(taskInFlow(task)),
      }),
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
  { environment, session, router, urls }: SignUpModelScope,
  supportEmail: string | undefined,
): SignUpNavigationModel {
  const { mode } = environment.userSettings.signUp;
  return {
    goToSignIn: () => void router.navigate(urls.signIn),
    goToAfterSignUp: () => {
      const task = session?.currentTask;
      void router.navigate(task ? urls.task(task, urls.afterSignUp) : urls.afterSignUp);
    },
    joinWaitlist: mode === 'waitlist' ? () => void router.navigate(urls.waitlist) : undefined,
    emailSupport: emailSupportFor(mode, supportEmail),
  };
}
