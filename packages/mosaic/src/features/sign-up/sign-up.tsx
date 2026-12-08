'use client';

import type { SignUpInitialValues } from '@clerk/shared/types';
import type { ReactElement, ReactNode } from 'react';
import { useState } from 'react';

import { MosaicRoutingScope } from '../../routing/routing-scope';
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
import { isReturnRoute, type SignUpRoute, signUpRoutes } from './sign-up.routes';
import { SignUpView } from './sign-up.view';
import { SignUpEmailLink } from './sign-up-email-link/sign-up-email-link';
import { SignUpProtect } from './sign-up-protect/sign-up-protect';
import { SignUpVerify } from './sign-up-verify/sign-up-verify';

export interface SignUpProps {
  /**
   * Where the sign-up keeps its open step: `virtual` in memory, `path` in the pathname under `path`. Hash and query
   * routing aren't supported yet.
   *
   * @default 'virtual'
   */
  routing?: Extract<RoutingMode, 'virtual' | 'path'>;
  /** The base the component's pages are nested under. Defaults per component. */
  path?: string;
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
  path = '/sign-up',
  ...props
}: SignUpProps & { routing: Extract<RoutingMode, 'virtual' | 'path'> }): ReactElement {
  const router = useRouterScope(signUpRoutes, { routing, path, root: 'start' });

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
}: Omit<SignUpProps, 'routing' | 'path'> & { router: SignUpRouter }): ReactElement {
  const [query] = useState(() => signUpArrivalQuery(new URLSearchParams(readWindowUrl()?.search)));
  const [ticket, setTicket] = useState(query.ticket);
  const arrival = useArrival(router.route);
  const model = useSignUpModel({
    initialValues,
    query,
    unsafeMetadata,
    showOptionalFields,
    ticket,
    clearTicket: () => setTicket(undefined),
  });

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  return (
    <SignUpFlow
      key={arrival}
      model={model}
      router={router}
    />
  );
}

function useArrival(route: SignUpRoute): number {
  const [arrival, setArrival] = useState({ count: 0, route });
  if (arrival.route !== route) {
    const arrives = isReturnRoute(route) && !isReturnRoute(arrival.route);
    setArrival({ count: arrives ? arrival.count + 1 : arrival.count, route });
  }
  return arrival.count;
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
