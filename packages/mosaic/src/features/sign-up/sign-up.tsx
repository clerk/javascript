'use client';

import type { SignUpInitialValues } from '@clerk/shared/types';
import type { ReactElement, ReactNode } from 'react';
import { useState } from 'react';

import type { MosaicLocationOptions } from '../../routing/use-mosaic-location';
import {
  isTaskChooseOrganizationReady,
  TaskChooseOrganizationContent,
  useTaskChooseOrganizationFlow,
} from '../task-choose-organization';
import { useSignUpController } from './sign-up.controller';
import type { SignUpReadyModel } from './sign-up.model';
import { ticketFromUrl, useSignUpModel } from './sign-up.model';
import { SignUpView } from './sign-up.view';
import { SignUpEmailLink } from './sign-up-email-link/sign-up-email-link';
import { SignUpProtect } from './sign-up-protect/sign-up-protect';
import { SignUpVerify } from './sign-up-verify/sign-up-verify';

export interface SignUpProps {
  /** Where the component's pages live: `virtual` keeps them in memory. Defaults per component. */
  routing?: MosaicLocationOptions['routing'];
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

export function SignUp({
  routing = 'virtual',
  path = '/sign-up',
  fallback = null,
  initialValues,
  unsafeMetadata,
  showOptionalFields,
}: SignUpProps): ReactElement | null {
  const [ticket, setTicket] = useState(ticketFromUrl);
  const model = useSignUpModel({
    initialValues,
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
      model={model}
      routing={routing}
      path={path}
    />
  );
}

function SignUpFlow({
  model,
  routing,
  path,
}: Required<MosaicLocationOptions> & { model: SignUpReadyModel }): ReactElement | null {
  const task = useTaskChooseOrganizationFlow({
    redirectUrlComplete: model.instance.afterSignUpUrl,
    enabled: model.session.type === 'task',
  });
  const controller = useSignUpController(model, {
    routing,
    path,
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
