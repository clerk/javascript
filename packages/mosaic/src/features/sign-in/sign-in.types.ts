import type { SignInNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import type { ReactNode } from 'react';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { UseFormResult } from '../../components/form';
import type { SignInRoute } from './sign-in.routes';

export type SignInMethod = { strategy: 'password' } | { strategy: 'passkey' };

export type SignInStatus = SignInNextStep['type'];

export type SignInResult = { startingMethod: SignInMethod | null } & (
  | { status: 'complete'; sessionId: string }
  | { status: Exclude<SignInStatus, 'complete'> }
);

export type SignInNext =
  | { type: 'route'; route: SignInRoute }
  | { type: 'finish'; sessionId: string }
  | { type: 'stay' };

export type SignInIdentifierField = 'email' | 'username' | 'email-or-username';

export interface SignInScreenFlow {
  isPending: boolean;
  globalErrorMessage?: string;
  onSubmit: () => void;
  onNext: (result: SignInResult) => void;
}

export interface SignInStartValues {
  identifier: string;
}

export interface SignInFactorOneValues {
  password: string;
}

export interface SignInStartViewProps {
  applicationName: string;
  identifierField: SignInIdentifierField;
  form: UseFormResult<SignInStartValues>;
  isPending: boolean;
  globalErrorMessage?: string;
  onSignUp?: () => void;
  onJoinWaitlist?: () => void;
}

export interface SignInFactorOneViewProps {
  identifier: string;
  form: UseFormResult<SignInFactorOneValues>;
  isPending: boolean;
  globalErrorMessage?: string;
  onEditIdentifier: () => void;
}

export interface SignInViewProps {
  screen: SignInRoute;
  start: ReactNode;
  factorOne: ReactNode;
  applicationLogo?: ApplicationLogoProps;
  renderBranding: boolean;
}
