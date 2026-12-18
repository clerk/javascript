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
  const { returnParams, ...redirects } = signUpRedirects(clerk, redirectProps, redirectParams, displayConfig);
  // TODO: Show setup-mfa here once task-setup-mfa has a flow to embed, so only reset-password opens on the sign-in page.
  const taskInFlow = (task: SessionTask | undefined): SignUpTaskKey | undefined =>
    task?.key === 'choose-organization' && !clerk.__internal_getOption('taskUrls')?.[task.key] ? task.key : undefined;

  const callback = (route: SignUpReturnRoute): string => routeUrl(route, undefined, { query: returnParams });

  return {
    ...redirects,
    callback,
    taskInFlow,
    navigateAfter: (landing, { keepsTaskInFlow }) =>
      navigateAfter(router, redirects[landing], {
        taskUrl: task => redirects.task(task, landing),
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
      void router.navigate(task ? urls.task(task, 'afterSignUp') : urls.afterSignUp);
    },
    joinWaitlist: mode === 'waitlist' ? () => void router.navigate(urls.waitlist) : undefined,
    emailSupport: emailSupportFor(mode, supportEmail),
  };
}
