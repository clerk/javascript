'use client';

import type { ReactElement } from 'react';
import { useMemo, useState } from 'react';

import { CardContext } from '../../components/card';
import { MosaicRoutingScope } from '../../routing/routing-scope';
import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { RouterScope } from '../../routing/use-router';
import { useRouterScope } from '../../routing/use-router';
import { readWindowUrl } from '../../routing/window-location';
import { hostedTaskStatus } from '../auth-flow/auth-flow.utils';
import {
  TaskChooseOrganizationContent,
  taskChooseOrganizationStatus,
  useTaskChooseOrganizationFlow,
} from '../task-choose-organization';
import { TaskSetupMfaContent, taskSetupMfaStatus, useTaskSetupMfaFlow } from '../task-setup-mfa/task-setup-mfa';
import { signUpArrivalQuery } from './sign-up.arrival';
import { useSignUpController } from './sign-up.controller';
import type { SignUpReadyModel } from './sign-up.model';
import { useSignUpModel } from './sign-up.model';
import { signUpRoutes } from './sign-up.routes';
import type { SignUpProps } from './sign-up.types';
import { SignUpView } from './sign-up.view';
import { SignUpEmailLink } from './sign-up-email-link/sign-up-email-link';
import { SignUpProtect } from './sign-up-protect/sign-up-protect';
import { SignUpVerify } from './sign-up-verify/sign-up-verify';

type SignUpRouter = RouterScope<typeof signUpRoutes>;

/**
 * A card that creates an account. It shows the fields, social and enterprise connections and wallets
 * set up in your app's settings in the Clerk Dashboard, asks the user to verify their email address or phone number, then
 * takes them through any task their new session needs, such as choosing an Organization or setting up two-step verification. It renders
 * `fallback` until Clerk loads. An invitation link opens the form with the invitation applied.
 *
 * `@clerk/react/preview` exports this component as it is. `<SignUp />` from `@clerk/nextjs/preview` wraps it with
 * Next.js routing defaults and documents those.
 *
 * There is no `SignIn` here yet, so an app keeps the existing `<SignIn />`. When a new user picks a social provider on
 * `<SignIn />` or Google One Tap and your app still needs something from them, such as legal consent or a
 * username, they're sent to the sign-up URL with that screen in its hash, such as `/sign-up#/continue`. With
 * `routing='path'` this component opens on that screen. With `routing='virtual'` it reads no screen from the hash
 * yet, so they arrive on the start form instead. While the existing Clerk UI is loaded, a Protect challenge during
 * sign-up shows in its modal.
 *
 * @example
 * `routing='virtual'` keeps the open screen in memory, so the URL does not change and the page needs no
 * catch-all route.
 *
 * ```tsx
 * <SignUp routing='virtual' />
 * ```
 */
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
  elevation,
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
  const cardDefaults = useMemo(() => ({ elevation }), [elevation]);

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  return (
    <CardContext.Provider value={cardDefaults}>
      <SignUpFlow
        model={model}
        router={router}
      />
    </CardContext.Provider>
  );
}

function SignUpFlow({ model, router }: { model: SignUpReadyModel; router: SignUpRouter }): ReactElement | null {
  const chooseOrganization = useTaskChooseOrganizationFlow({
    redirectUrlComplete: model.instance.afterSignUpUrl,
    hostsTask: model.hostsTask,
    enabled: model.session.type === 'task' && model.session.key === 'choose-organization',
  });
  const mfaTask = useTaskSetupMfaFlow({
    redirectUrlComplete: model.instance.afterSignUpUrl,
    hostsTask: model.hostsTask,
  });
  // As in sign-in: Clerk ends setup-mfa as soon as a method is added, before the user has seen the backup codes.
  const session: SignUpReadyModel['session'] = mfaTask.keepsTask ? { type: 'task', key: 'setup-mfa' } : model.session;
  const task = hostedTaskStatus(session, {
    'choose-organization': taskChooseOrganizationStatus(chooseOrganization),
    'setup-mfa': taskSetupMfaStatus(mfaTask),
  });
  const controller = useSignUpController({ ...model, session }, { router, task });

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
      taskChooseOrganization={<TaskChooseOrganizationContent controller={chooseOrganization} />}
      taskSetupMfa={<TaskSetupMfaContent flow={mfaTask} />}
    />
  );
}
