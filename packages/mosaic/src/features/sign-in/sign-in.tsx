'use client';

import type { ReactElement, ReactNode } from 'react';

import { MosaicRoutingScope } from '../../routing/routing-scope';
import type { RouterScope } from '../../routing/use-router';
import { useRouterScope } from '../../routing/use-router';
import { hostedTaskStatus } from '../auth-flow/auth-flow.utils';
import {
  TaskChooseOrganizationContent,
  taskChooseOrganizationStatus,
  useTaskChooseOrganizationFlow,
} from '../task-choose-organization';
import {
  TaskResetPasswordContent,
  taskResetPasswordStatus,
  useTaskResetPasswordFlow,
} from '../task-reset-password/task-reset-password';
import { TaskSetupMfaContent, taskSetupMfaStatus, useTaskSetupMfaFlow } from '../task-setup-mfa/task-setup-mfa';
import { useSignInController } from './sign-in.controller';
import type { SignInReadyModel } from './sign-in.model';
import { useSignInModel } from './sign-in.model';
import type { SignInRedirectProps } from './sign-in.redirects';
import { signInRoutes } from './sign-in.routes';
import type { SignInProviderProps } from './sign-in.scope.model';
import type { SignInProps } from './sign-in.types';
import { isCodeMethod } from './sign-in.utils';
import { SignInView } from './sign-in.view';
import { SignInFactorOneCode } from './sign-in-factor-one/sign-in-factor-one-code';
import { SignInFactorOnePassword } from './sign-in-factor-one/sign-in-factor-one-password';
import { SignInFactorTwoBackupCode } from './sign-in-factor-two/sign-in-factor-two-backup-code';
import { SignInFactorTwoCode } from './sign-in-factor-two/sign-in-factor-two-code';
import { SignInFactorTwoTotp } from './sign-in-factor-two/sign-in-factor-two-totp';
import { SignInResetPassword } from './sign-in-reset-password/sign-in-reset-password';
import { SignInStart } from './sign-in-start/sign-in-start';

type SignInRouting = NonNullable<SignInProps['routing']>;

type SignInRouter = RouterScope<typeof signInRoutes>;

/**
 * A card that signs a user in with an email address or username and then a password, an email code or an SMS code, or
 * with a social connection. It also resets a forgotten password, asks for a second factor or checks a new device when
 * the sign-in needs one, then takes the user through any task their new session needs, such as choosing an
 * Organization. It renders `fallback` until Clerk loads.
 *
 * `@clerk/react/preview` exports this component as it is. `<SignIn />` from `@clerk/nextjs/preview` wraps it with
 * Next.js path routing and documents that.
 *
 * It doesn't support everything the existing `<SignIn />` does yet. Keep the existing one if your app uses:
 *
 * - A phone number as an identifier.
 * - Passkeys or email links, as a first or second factor.
 * - Enterprise connections or Web3 wallets.
 * - Invitation or sign-in token links, which carry `__clerk_ticket`.
 * - Sign-in and sign-up in one flow. The existing `<SignIn />` does this when `signInUrl` is a path in your app and
 *   `signUpUrl` isn't set, unless sign-up is restricted.
 *
 * A Protect challenge during sign-in shows in the existing Clerk UI's modal, so it needs that UI loaded.
 *
 * When a social sign-in creates an account and your app still needs something from the new user, such as legal consent
 * or a username, they're sent to `signUpUrl` with that screen in its hash, such as `/sign-up#/continue`.
 *
 * @example
 * `routing='virtual'` keeps the open screen in memory, so the URL does not change and the page needs no
 * catch-all route.
 *
 * ```tsx
 * <SignIn routing='virtual' />
 * ```
 */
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
  oidcPrompt,
  transferable,
  unsafeMetadata,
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
        provider={{ oidcPrompt, transferable, unsafeMetadata }}
      />
    </MosaicRoutingScope>
  );
}

function SignInContent({
  router,
  fallback,
  redirects,
  routing,
  provider,
}: {
  router: SignInRouter;
  fallback: ReactNode;
  redirects: SignInRedirectProps;
  routing: { routing: SignInRouting; path: string };
  provider: SignInProviderProps;
}): ReactElement {
  const model = useSignInModel({ redirects, routing, provider });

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
  const chooseOrganization = useTaskChooseOrganizationFlow({
    redirectUrlComplete: model.afterSignInUrl,
    hostsTask: model.hostsTask,
    enabled: model.session.type === 'task' && model.session.key === 'choose-organization',
  });
  const passwordTask = useTaskResetPasswordFlow({
    redirectUrlComplete: model.afterSignInUrl,
    hostsTask: model.hostsTask,
  });
  const mfaTask = useTaskSetupMfaFlow({
    redirectUrlComplete: model.afterSignInUrl,
    hostsTask: model.hostsTask,
  });
  // Clerk ends setup-mfa as soon as a method is added, before the user has seen the backup codes, so the card keeps the
  // task and its route until Continue settles, even once the session names the next task or none.
  const session: SignInReadyModel['session'] = mfaTask.keepsTask ? { type: 'task', key: 'setup-mfa' } : model.session;
  const task = hostedTaskStatus(session, {
    'choose-organization': taskChooseOrganizationStatus(chooseOrganization),
    'reset-password': taskResetPasswordStatus(passwordTask),
    'setup-mfa': taskSetupMfaStatus(mfaTask),
  });
  const controller = useSignInController({ ...model, session }, { router, task });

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
      taskChooseOrganization={<TaskChooseOrganizationContent controller={chooseOrganization} />}
      taskResetPassword={<TaskResetPasswordContent flow={passwordTask} />}
      taskSetupMfa={<TaskSetupMfaContent flow={mfaTask} />}
      applicationLogo={app.applicationLogo}
      renderBranding={app.renderBranding}
    />
  );
}
