'use client';

import type { ReactElement, ReactNode } from 'react';

import { MosaicRoutingScope } from '../../routing/routing-scope';
import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { RouterScope } from '../../routing/use-router';
import { useRouterScope } from '../../routing/use-router';
import { useSignInController } from './sign-in.controller';
import type { SignInReadyModel } from './sign-in.model';
import { useSignInModel } from './sign-in.model';
import type { SignInRedirectProps } from './sign-in.redirects';
import { signInRoutes } from './sign-in.routes';
import { SignInView } from './sign-in.view';
import { useSignInFactorOneController } from './sign-in-factor-one/sign-in-factor-one.controller';
import { SignInFactorOneCode } from './sign-in-factor-one/sign-in-factor-one-code';
import { SignInFactorOneHelpView, SignInFactorOneNoMethodsView } from './sign-in-factor-one/sign-in-factor-one-help';
import { SignInFactorOneMethodsView } from './sign-in-factor-one/sign-in-factor-one-methods';
import { SignInFactorOnePassword } from './sign-in-factor-one/sign-in-factor-one-password';
import { SignInStart } from './sign-in-start/sign-in-start';

type SignInRouting = Extract<RoutingMode, 'virtual' | 'path'>;

export interface SignInProps extends SignInRedirectProps {
  /**
   * Where the sign-in keeps its open step: `virtual` in memory, `path` in the pathname under `path`. Hash and query
   * routing aren't supported yet.
   *
   * @default 'virtual'
   */
  routing?: SignInRouting;
  /**
   * The base the sign-in's pages are nested under.
   *
   * @default '/sign-in'
   */
  path?: string;
  fallback?: ReactNode;
}

type SignInRouter = RouterScope<typeof signInRoutes>;

export function SignIn({ routing = 'virtual', ...props }: SignInProps): ReactElement {
  return (
    <RoutedSignIn
      key={routing}
      {...props}
      routing={routing}
    />
  );
}

function RoutedSignIn({
  routing,
  path = '/sign-in',
  fallback = null,
  ...redirects
}: SignInProps & { routing: SignInRouting }): ReactElement {
  const router = useRouterScope(signInRoutes, { routing, path, root: 'start' });
  return (
    <MosaicRoutingScope scope={router.scope}>
      <SignInContent
        router={router}
        fallback={fallback}
        redirects={redirects}
        routing={{ routing, path }}
      />
    </MosaicRoutingScope>
  );
}

function SignInContent({
  router,
  fallback,
  redirects,
  routing,
}: {
  router: SignInRouter;
  fallback: ReactNode;
  redirects: SignInRedirectProps;
  routing: { routing: SignInRouting; path: string };
}): ReactElement {
  const model = useSignInModel({ redirects, routing });

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  return (
    <SignInFlow
      model={model}
      router={router}
    />
  );
}

function SignInFlow({ model, router }: { model: SignInReadyModel; router: SignInRouter }): ReactElement | null {
  const controller = useSignInController(model, { router });
  const isFactorOne = controller.status === 'ready' && controller.screen === 'factorOne';
  const factorOneState = useSignInFactorOneController({
    active: isFactorOne,
    factorOne: controller.status === 'ready' ? controller.model.factorOne : model.factorOne,
    onDismissError: () => {
      if (controller.status === 'ready') {
        controller.factorOne.onSubmit();
      }
    },
  });

  if (controller.status === 'hidden' || (isFactorOne && !factorOneState.screen)) {
    return null;
  }

  const { app, start, factorOne } = controller.model;
  const screen = isFactorOne && factorOneState.screen ? factorOneState.screen : 'start';
  const direction = isFactorOne ? factorOneState.direction : -1;
  const factorOneProps = {
    ...controller.factorOne,
    factorOne,
    applicationName: app.applicationName,
    onUseAnotherMethod: factorOneState.onUseAnotherMethod,
  };

  return (
    <SignInView
      screen={screen}
      direction={direction}
      start={
        <SignInStart
          {...controller.start}
          start={start}
          applicationName={app.applicationName}
        />
      }
      factorOnePassword={
        screen === 'factorOnePassword' ? (
          <SignInFactorOnePassword
            key={factorOneState.cardKey}
            {...factorOneProps}
            onShowHelp={factorOneState.onShowHelp}
          />
        ) : null
      }
      factorOneCode={
        screen === 'factorOneCode' && factorOneState.codeMethod ? (
          <SignInFactorOneCode
            key={factorOneState.cardKey}
            {...factorOneProps}
            method={factorOneState.codeMethod}
            preparedMethodId={factorOneState.preparedMethodId}
            onPrepared={factorOneState.onPrepared}
          />
        ) : null
      }
      factorOneMethods={
        <SignInFactorOneMethodsView
          methods={factorOneState.alternativeMethods}
          onSelectMethod={factorOneState.onSelectMethod}
          onShowHelp={factorOneState.onShowHelp}
          onBack={factorOneState.onBack}
        />
      }
      factorOneHelp={
        <SignInFactorOneHelpView
          onEmailSupport={factorOne.emailSupport}
          onBack={factorOneState.onBack}
        />
      }
      factorOneNoMethods={
        <SignInFactorOneNoMethodsView
          onEmailSupport={factorOne.emailSupport}
          onBack={controller.factorOne.onEditIdentifier}
        />
      }
      applicationLogo={app.applicationLogo}
      renderBranding={app.renderBranding}
    />
  );
}
