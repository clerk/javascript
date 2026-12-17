'use client';

import type { ReactElement, ReactNode } from 'react';

import { MosaicRoutingScope } from '../../routing/routing-scope';
import { mountPath } from '../../routing/slot';
import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { RouterScope } from '../../routing/use-router';
import { useRouterScope } from '../../routing/use-router';
import { useSignInController } from './sign-in.controller';
import type { SignInReadyModel } from './sign-in.model';
import { useSignInModel } from './sign-in.model';
import type { SignInRedirectProps } from './sign-in.redirects';
import { signInRoutes } from './sign-in.routes';
import { isCodeMethod } from './sign-in.utils';
import { SignInView } from './sign-in.view';
import { SignInFactorOneCode } from './sign-in-factor-one/sign-in-factor-one-code';
import { SignInFactorOnePassword } from './sign-in-factor-one/sign-in-factor-one-password';
import { SignInFactorTwoBackupCode } from './sign-in-factor-two/sign-in-factor-two-backup-code';
import { SignInFactorTwoCode } from './sign-in-factor-two/sign-in-factor-two-code';
import { SignInFactorTwoTotp } from './sign-in-factor-two/sign-in-factor-two-totp';
import { SignInResetPassword } from './sign-in-reset-password/sign-in-reset-password';
import { SignInStart } from './sign-in-start/sign-in-start';

type SignInRouting = Extract<RoutingMode, 'virtual' | 'path'>;

interface SignInOptions extends SignInRedirectProps {
  /**
   * Where the sign-in keeps its open step: `virtual` in memory, `path` in the pathname under `path`. Hash and query
   * routing aren't supported yet.
   *
   * @default 'virtual'
   */
  routing?: SignInRouting;
  /**
   * The path of the page the sign-in is on, such as `/sign-in`. Its steps are added after it, as in
   * `/sign-in/factor-one`, so this tells Clerk which part of the URL is yours and which part is the
   * step. Required with path routing. The other routing modes don't use it.
   */
  path?: string;
  /**
   * A name that tells this component apart from others on the page. You only need it when the page also
   * has another Clerk component with its own pages or steps, such as `<UserProfile />` or
   * `<OrganizationProfile />`. Only one of them can be without a key, and no two can share one.
   *
   * The same goes for virtual routing. The URL doesn't show the open step there, but some actions leave
   * your app and come back, such as signing in with a social account. The key makes sure the user comes
   * back to the right component.
   *
   * Path routing doesn't use it.
   */
  routingKey?: string;
  fallback?: ReactNode;
}

export type SignInProps = SignInOptions & ({ routing?: 'virtual' } | { routing: 'path'; path: string });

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
  path: mountedAt,
  routingKey,
  fallback = null,
  ...redirects
}: SignInOptions & { routing: SignInRouting }): ReactElement {
  const path = mountPath(routing, mountedAt, 'SignIn');
  const router = useRouterScope(signInRoutes, { routing, path, routingKey, name: 'SignIn', root: 'start' });

  if (router.route === undefined) {
    return <>{fallback}</>;
  }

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
  routing: { routing: SignInRouting; path?: string };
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

  if (controller.status === 'hidden') {
    return null;
  }

  const { app, start, factorOne, factorTwo, resetPassword } = controller.model;
  const { codeMethod, factorTwoMethod } = controller;

  return (
    <SignInView
      screen={controller.screen}
      direction={controller.direction}
      start={
        <SignInStart
          {...controller.start}
          start={start}
          applicationName={app.applicationName}
        />
      }
      password={
        <SignInFactorOnePassword
          key={factorOne.signInId}
          {...controller.factorOne}
          factorOne={factorOne}
          applicationName={app.applicationName}
        />
      }
      code={
        codeMethod ? (
          <SignInFactorOneCode
            key={`${factorOne.signInId}:${codeMethod.id}`}
            {...controller.factorOne}
            factorOne={factorOne}
            applicationName={app.applicationName}
            method={codeMethod}
          />
        ) : null
      }
      methods={controller.methods}
      forgotPassword={controller.forgotPassword}
      passwordPwned={controller.passwordPwned}
      passwordCompromised={controller.passwordCompromised}
      help={controller.help}
      noMethods={controller.noMethods}
      factorTwoCode={
        factorTwoMethod && isCodeMethod(factorTwoMethod) ? (
          <SignInFactorTwoCode
            key={`${factorTwo.signInId}:${factorTwoMethod.id}`}
            {...controller.factorTwo}
            factorTwo={factorTwo}
            applicationName={app.applicationName}
            method={factorTwoMethod}
          />
        ) : (
          <SignInFactorTwoTotp
            key={factorTwo.signInId}
            {...controller.factorTwo}
            factorTwo={factorTwo}
            applicationName={app.applicationName}
          />
        )
      }
      factorTwoBackupCode={
        <SignInFactorTwoBackupCode
          key={factorTwo.signInId}
          {...controller.factorTwo}
          factorTwo={factorTwo}
          applicationName={app.applicationName}
        />
      }
      factorTwoMethods={controller.factorTwoMethods}
      factorTwoHelp={controller.factorTwoHelp}
      resetPassword={
        <SignInResetPassword
          key={resetPassword.signInId}
          {...controller.resetPassword}
          resetPassword={resetPassword}
        />
      }
      applicationLogo={app.applicationLogo}
      renderBranding={app.renderBranding}
    />
  );
}
