'use client';

import type { SignUpInitialValues, SignUpProps as ClerkSignUpProps } from '@clerk/shared/types';
import type { ReactElement, ReactNode } from 'react';
import { useMemo, useState } from 'react';

import type { CardElevationProps } from '../../components/card';
import { CardContext } from '../../components/card';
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
import type { SignUpRedirectProps } from './sign-up.redirects';
import { signUpRoutes } from './sign-up.routes';
import { SignUpView } from './sign-up.view';
import { SignUpEmailLink } from './sign-up-email-link/sign-up-email-link';
import { SignUpProtect } from './sign-up-protect/sign-up-protect';
import { SignUpVerify } from './sign-up-verify/sign-up-verify';

/**
 * Everything `<SignUp />` takes: where its screens live, what the form starts with, what the new user carries, and
 * where the user goes next.
 */
export interface SignUpProps extends SignUpRedirectProps, Pick<ClerkSignUpProps, 'oidcPrompt'>, CardElevationProps {
  /**
   * The value of the OIDC [`prompt` parameter](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest)
   * to send when the user signs up with a social or enterprise connection, such as `'login'` or
   * `'consent'`.
   */
  oidcPrompt?: ClerkSignUpProps['oidcPrompt'];
  /**
   * How the sign-up keeps track of the open screen. `virtual` keeps it in memory, so the URL does not
   * change. `path` puts it in the URL's pathname, under `path`.
   *
   * @default 'virtual'
   */
  routing?: Extract<RoutingMode, 'virtual' | 'path'>;
  /**
   * The URL path the sign-up's screens sit under when `routing` is `'path'`, such as `/sign-up` for
   * `/sign-up/verify-email-address`.
   *
   * @default '/sign-up'
   */
  path?: string;
  /** Rendered while Clerk loads. */
  fallback?: ReactNode;
  /**
   * Fills in the form's fields when it opens. A value in the URL's query, such as `email_address`, wins over these,
   * and a field the sign-up in progress already has keeps its own value.
   */
  initialValues?: SignUpInitialValues;
  /**
   * Data saved to the new user's `unsafeMetadata`. The user can change it later from the browser, so
   * don't store anything sensitive in it.
   */
  unsafeMetadata?: SignUpUnsafeMetadata;
  /**
   * When set to `true`, shows the fields your app's settings in the Clerk Dashboard mark as optional,
   * each labelled "Optional". Otherwise only required fields appear, plus the email or phone field when
   * the user can sign up with either.
   *
   * @default false
   */
  showOptionalFields?: boolean;
}

type SignUpRouter = RouterScope<typeof signUpRoutes>;

/**
 * A card that creates an account. It shows the fields, social and enterprise connections and wallets
 * set up in your app's settings in the Clerk Dashboard, asks the user to verify their email address or phone number, then
 * takes them through any task their new session needs, such as choosing an organization. It renders
 * `fallback` until Clerk answers. An invitation link opens the form with the invitation applied.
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
