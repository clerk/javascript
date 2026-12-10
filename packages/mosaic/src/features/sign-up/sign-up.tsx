'use client';

import type { SignUpInitialValues, SignUpProps as ClerkSignUpProps } from '@clerk/shared/types';
import type { ReactElement, ReactNode } from 'react';
import { useState } from 'react';

import { MosaicRoutingScope } from '../../routing/routing-scope';
import { mountPath } from '../../routing/slot';
import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { RouterScope } from '../../routing/use-router';
import { useRouterScope } from '../../routing/use-router';
import { readWindowUrl } from '../../routing/window-location';
import {
  isTaskChooseOrganizationReady,
  TaskChooseOrganizationContent,
  useTaskChooseOrganizationFlow,
} from '../task-choose-organization';
import { signUpArrivalQuery } from './sign-up.arrival';
import { useSignUpController } from './sign-up.controller';
import type { SignUpReadyModel } from './sign-up.model';
import { useSignUpModel } from './sign-up.model';
import type { SignUpRedirectProps } from './sign-up.redirects';
import { signUpRoutes } from './sign-up.routes';
import { SignUpView } from './sign-up.view';
import { SignUpEmailLink } from './sign-up-email-link/sign-up-email-link';
import { SignUpProtect } from './sign-up-protect/sign-up-protect';
import { SignUpVerify } from './sign-up-verify/sign-up-verify';

export interface SignUpProps extends SignUpRedirectProps, Pick<ClerkSignUpProps, 'oidcPrompt'> {
  /**
   * Where the sign-up keeps its open step: `virtual` in memory, `path` in the pathname under `path`. Hash and query
   * routing aren't supported yet.
   *
   * @default 'virtual'
   */
  routing?: Extract<RoutingMode, 'virtual' | 'path'>;
  /**
   * The pathname the sign-up is mounted at in path routing. Its steps go under it, as in
   * `/sign-up/continue`. Virtual routing doesn't use it.
   */
  path?: string;
  /**
   * Keeps the sign-up's step under its own name, for a page with another routed component on it.
   * Only one routed component on a page can do without one. Links Clerk builds to the page reach the
   * component without one. Path routing doesn't use it.
   */
  routingKey?: string;
  fallback?: ReactNode;
  initialValues?: SignUpInitialValues;
  unsafeMetadata?: SignUpUnsafeMetadata;
  /**
   * Shows the fields the instance marks as optional, each with an "Optional" hint. When `false`, only required
   * fields appear, plus the email or phone field when the user can sign up with either.
   *
   * @default false
   */
  showOptionalFields?: boolean;
}

type SignUpRouter = RouterScope<typeof signUpRoutes>;

export function SignUp({ routing = 'virtual', ...props }: SignUpProps): ReactElement {
  return (
    <RoutedSignUp
      key={routing}
      {...props}
      routing={routing}
    />
  );
}

function RoutedSignUp({
  routing,
  path,
  routingKey,
  ...props
}: SignUpProps & { routing: Extract<RoutingMode, 'virtual' | 'path'> }): ReactElement {
  const router = useRouterScope(signUpRoutes, {
    routing,
    path: mountPath(routing, path, '/sign-up', 'SignUp'),
    routingKey,
    name: 'SignUp',
    root: 'start',
  });

  return (
    <MosaicRoutingScope scope={router.scope}>
      <SignUpContent
        {...props}
        router={router}
      />
    </MosaicRoutingScope>
  );
}

function SignUpContent({
  router,
  fallback = null,
  initialValues,
  unsafeMetadata,
  showOptionalFields,
  oidcPrompt,
  forceRedirectUrl,
  fallbackRedirectUrl,
  signInForceRedirectUrl,
  signInFallbackRedirectUrl,
  signInUrl,
  waitlistUrl,
}: Omit<SignUpProps, 'routing' | 'path'> & { router: SignUpRouter }): ReactElement {
  const [query] = useState(() => signUpArrivalQuery(new URLSearchParams(readWindowUrl()?.search)));
  const [ticket, setTicket] = useState(query.ticket);
  const model = useSignUpModel({
    initialValues,
    query,
    unsafeMetadata,
    showOptionalFields,
    oidcPrompt,
    redirects: {
      forceRedirectUrl,
      fallbackRedirectUrl,
      signInForceRedirectUrl,
      signInFallbackRedirectUrl,
      signInUrl,
      waitlistUrl,
    },
    ticket,
    clearTicket: () => setTicket(undefined),
  });

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  return (
    <SignUpFlow
      model={model}
      router={router}
    />
  );
}

function SignUpFlow({ model, router }: { model: SignUpReadyModel; router: SignUpRouter }): ReactElement | null {
  const task = useTaskChooseOrganizationFlow({
    redirectUrlComplete: model.instance.afterSignUpUrl,
    enabled: model.session.type === 'task',
  });
  const controller = useSignUpController(model, {
    router,
    isTaskLoaded: isTaskChooseOrganizationReady(task),
  });

  if (controller.status === 'hidden') {
    return null;
  }

  const { status: _status, attempt, verifyEmail, verifyEmailLink, verifyPhone, protectCheck, ...view } = controller;

  return (
    <SignUpView
      {...view}
      verifyEmail={
        verifyEmailLink ? (
          <SignUpEmailLink
            key={attempt}
            {...verifyEmailLink}
          />
        ) : (
          <SignUpVerify
            key={attempt}
            channel='email'
            {...verifyEmail}
          />
        )
      }
      verifyPhone={
        <SignUpVerify
          key={attempt}
          channel='phone'
          {...verifyPhone}
        />
      }
      protectCheck={
        <SignUpProtect
          key={protectCheck.protect.challengeId}
          {...protectCheck}
        />
      }
      applicationName={model.app.applicationName}
      applicationLogo={model.app.applicationLogo}
      renderBranding={model.app.renderBranding}
      taskChooseOrganization={<TaskChooseOrganizationContent controller={task} />}
    />
  );
}
