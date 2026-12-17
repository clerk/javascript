'use client';

import type { ReactElement } from 'react';
import { useMemo, useState } from 'react';

import { CardContext } from '../../components/card';
import { MosaicRoutingScope } from '../../routing/routing-scope';
import { mountPath } from '../../routing/slot';
import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { RouterScope } from '../../routing/use-router';
import { useRouterScope } from '../../routing/use-router';
import { useSearchParams } from '../../routing/use-url';
import {
  isTaskChooseOrganizationReady,
  TaskChooseOrganizationContent,
  useTaskChooseOrganizationFlow,
} from '../task-choose-organization';
import { signUpArrivalQuery } from './sign-up.arrival';
import { useSignUpController } from './sign-up.controller';
import type { SignUpReadyModel } from './sign-up.model';
import { useSignUpModel } from './sign-up.model';
import { signUpRoutes } from './sign-up.routes';
import type { SignUpOptions, SignUpProps } from './sign-up.types';
import { SignUpView } from './sign-up.view';
import { SignUpEmailLink } from './sign-up-email-link/sign-up-email-link';
import { SignUpProtect } from './sign-up-protect/sign-up-protect';
import { SignUpVerify } from './sign-up-verify/sign-up-verify';

type SignUpRouter = RouterScope<typeof signUpRoutes>;

/**
 * A card that creates an account. It shows the fields, social and enterprise connections and wallets
 * set up in your app's settings in the Clerk Dashboard, asks the user to verify their email address or phone number, then
 * takes them through any task their new session needs, such as choosing an Organization. It renders
 * `fallback` until Clerk loads. An invitation link opens the form with the invitation applied.
 *
 * `@clerk/react/preview` exports this component as it is. `<SignUp />` from `@clerk/nextjs/preview` wraps it with
 * Next.js routing defaults and documents those.
 *
 * There is no `SignIn` here yet, so an app keeps the existing `<SignIn />`. When a new user picks a social provider on
 * `<SignIn />` or Google One Tap and your app still needs something from them, such as legal consent or a
 * username, they're sent to the sign-up URL with that screen in its hash, such as `/sign-up#/continue`. This
 * component opens on that screen, unless it has a `routingKey` with `routing='virtual'`. While the existing Clerk UI
 * is loaded, a Protect challenge during sign-up shows in its modal.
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
  path,
  routingKey,
  ...props
}: SignUpOptions & { routing: Extract<RoutingMode, 'virtual' | 'path'> }): ReactElement {
  const router = useRouterScope(signUpRoutes, {
    routing,
    path: mountPath(routing, path, 'SignUp'),
    routingKey,
    name: 'SignUp',
    root: 'start',
  });

  if (router.route === undefined) {
    return <>{props.fallback}</>;
  }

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
}: Omit<SignUpOptions, 'routing' | 'path'> & { router: SignUpRouter }): ReactElement {
  const searchParams = useSearchParams();
  const [query] = useState(() => signUpArrivalQuery(searchParams));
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
