import { useId } from 'react';

import { fill, isLocalizableError } from '../../localization';
import { setup } from '../../machine/setup';
import { useMachine } from '../../machine/use-machine';
import { toLocalizableError } from '../../utils/errors';
import { OFFLINE_ACCESS_SCOPE, PRIVATE_METADATA_SCOPE } from '../oauth-consent/oauth-consent.utils';
import type {
  OAuthDeviceRequest,
  OAuthDeviceVerificationCallbacks,
  OAuthDeviceVerificationCodeError,
  OAuthDeviceVerificationConfirmation,
  OAuthDeviceVerificationMessages,
  OAuthDeviceVerificationReadyModel,
  OAuthDeviceVerificationStep,
  OAuthDeviceVerificationViewProps,
} from './oauth-device-verification.types';
import {
  decisionErrorStep,
  isValidOAuthDeviceUserCode,
  lookupErrorStep,
  lookupStep,
  normalizeOAuthDeviceUserCode,
} from './oauth-device-verification.utils';

interface OAuthDeviceVerificationContext {
  arrivalUserCode: string;
  userCode: string;
  codeError: OAuthDeviceVerificationCodeError | undefined;
  request: OAuthDeviceRequest | undefined;
  organizationId: string | null;
  deps: OAuthDeviceVerificationCallbacks;
}

type OAuthDeviceVerificationEvent =
  | { type: 'TYPE'; value: string }
  | { type: 'SUBMIT' }
  | { type: 'SELECT_ORGANIZATION'; organizationId: string }
  | { type: 'APPROVE' }
  | { type: 'DENY' }
  | { type: 'RESET' };

const { createMachine, assign, fromPromise } = setup<OAuthDeviceVerificationContext, OAuthDeviceVerificationEvent>();

function notSeated(): Promise<never> {
  return Promise.reject(new Error('OAuth device verification deps are not seated'));
}

function errorCode(error: unknown): string | undefined {
  const description = toLocalizableError(error);
  return isLocalizableError(description) ? description.code : undefined;
}

function logFailure(step: OAuthDeviceVerificationStep, code: string | undefined, error: unknown) {
  // toLocalizableError already logged a failure that has no Clerk code.
  if (step === 'error' && code !== undefined) {
    console.error('[Clerk] OAuth device verification failed', error);
  }
}

const decisionError = ({ event }: { event: { error: unknown } }) => {
  const code = errorCode(event.error);
  const target = decisionErrorStep(code);
  logFailure(target, code, event.error);
  return { target };
};

const outcome = { type: 'final' } as const;

const oauthDeviceVerificationMachine = createMachine({
  id: 'oauthDeviceVerification',
  initial: 'arriving',
  context: {
    arrivalUserCode: '',
    userCode: '',
    codeError: undefined,
    request: undefined,
    organizationId: null,
    deps: { lookup: notSeated, approve: notSeated, deny: notSeated },
  },
  states: {
    arriving: {
      always: [
        { guard: ctx => ctx.arrivalUserCode === '', target: 'entry' },
        {
          guard: ctx => isValidOAuthDeviceUserCode(ctx.arrivalUserCode),
          target: 'lookingUp',
          actions: assign(ctx => ({ userCode: normalizeOAuthDeviceUserCode(ctx.arrivalUserCode) })),
        },
        {
          target: 'entry',
          actions: assign(ctx => ({
            userCode: normalizeOAuthDeviceUserCode(ctx.arrivalUserCode),
            codeError: 'invalid' as const,
          })),
        },
      ],
    },
    entry: {
      on: {
        TYPE: {
          actions: assign((_, event) => ({ userCode: event.value, codeError: undefined })),
        },
        SUBMIT: [
          {
            guard: ctx => isValidOAuthDeviceUserCode(ctx.userCode),
            target: 'lookingUp',
            actions: assign(ctx => ({ userCode: normalizeOAuthDeviceUserCode(ctx.userCode), codeError: undefined })),
          },
          { actions: assign(() => ({ codeError: 'invalid' as const })) },
        ],
      },
    },
    lookingUp: {
      invoke: fromPromise(ctx => ctx.deps.lookup(ctx.userCode), {
        onDone: ({ event }) => {
          const target = lookupStep(event.output.status);
          return {
            target,
            context: { request: event.output, organizationId: event.output.defaultOrganizationId },
          };
        },
        onError: ({ event }) => {
          const code = errorCode(event.error);
          const target = lookupErrorStep(code);
          logFailure(target, code, event.error);
          return target === 'entry' ? { target, context: { codeError: 'unknown' } } : { target };
        },
      }),
    },
    confirmation: {
      on: {
        SELECT_ORGANIZATION: { actions: assign((_, event) => ({ organizationId: event.organizationId })) },
        APPROVE: 'approving',
        DENY: 'denying',
      },
    },
    approving: {
      invoke: fromPromise(ctx => ctx.deps.approve(ctx.userCode, ctx.organizationId), {
        onDone: 'approved',
        onError: decisionError,
      }),
    },
    denying: {
      invoke: fromPromise(ctx => ctx.deps.deny(ctx.userCode), {
        onDone: 'denied',
        onError: decisionError,
      }),
    },
    approved: outcome,
    alreadyApproved: outcome,
    denied: outcome,
    alreadyDenied: outcome,
    consumed: outcome,
    alreadyDecided: outcome,
    expired: outcome,
    rateLimited: outcome,
    error: {
      on: {
        RESET: {
          target: 'entry',
          actions: assign(() => ({ userCode: '', codeError: undefined, request: undefined, organizationId: null })),
        },
      },
    },
  },
});

type MachineState = keyof typeof oauthDeviceVerificationMachine.states;

const VIEW_STEPS: Record<MachineState, OAuthDeviceVerificationStep> = {
  arriving: 'entry',
  entry: 'entry',
  lookingUp: 'entry',
  confirmation: 'confirmation',
  approving: 'confirmation',
  denying: 'confirmation',
  approved: 'approved',
  alreadyApproved: 'alreadyApproved',
  denied: 'denied',
  alreadyDenied: 'alreadyDenied',
  consumed: 'consumed',
  alreadyDecided: 'alreadyDecided',
  expired: 'expired',
  rateLimited: 'rateLimited',
  error: 'error',
};

const PENDING_DECISIONS: Partial<Record<MachineState, 'approve' | 'deny'>> = {
  approving: 'approve',
  denying: 'deny',
};

export function useOAuthDeviceVerificationController(
  model: OAuthDeviceVerificationReadyModel,
  messages: OAuthDeviceVerificationMessages,
): OAuthDeviceVerificationViewProps {
  const { lookup, approve, deny, initialUserCode } = model;
  const [snapshot, send, actor] = useMachine(oauthDeviceVerificationMachine, {
    context: { arrivalUserCode: initialUserCode, deps: { lookup, approve, deny } },
  });
  const formId = useId();
  const { value, context } = snapshot;
  const m = messages;
  const codeErrors: Record<OAuthDeviceVerificationCodeError, string> = {
    invalid: m.entry.invalidCode,
    unknown: m.entry.unknownCode,
  };

  return {
    messages,
    step: VIEW_STEPS[value],
    identifier: model.identifier,
    applicationName: model.applicationName,
    applicationLogo: model.applicationLogo,
    applicationLogomarkUrl: model.applicationLogomarkUrl,
    applicationLogoUrl: model.applicationLogoUrl,
    renderBranding: model.renderBranding,
    entry: {
      formId,
      userCode: context.userCode,
      errorMessage: context.codeError ? codeErrors[context.codeError] : undefined,
      isPending: value === 'lookingUp',
      onUserCodeChange: userCode => send({ type: 'TYPE', value: normalizeOAuthDeviceUserCode(userCode) }),
      onSubmit: event => {
        event.preventDefault();
        send({ type: 'SUBMIT' });
      },
    },
    confirmation: context.request
      ? toConfirmation(context.request, context.organizationId, {
          messages,
          applicationName: model.applicationName,
          pendingDecision: PENDING_DECISIONS[value],
          onOrganizationIdChange: organizationId => send({ type: 'SELECT_ORGANIZATION', organizationId }),
          onApprove: () => send({ type: 'APPROVE' }),
          onDeny: () => send({ type: 'DENY' }),
        })
      : undefined,
    onReset: actor.can({ type: 'RESET' }) ? () => send({ type: 'RESET' }) : undefined,
  };
}

function toConfirmation(
  request: OAuthDeviceRequest,
  organizationId: string | null,
  {
    messages: m,
    applicationName,
    ...actions
  }: Pick<
    OAuthDeviceVerificationConfirmation,
    'pendingDecision' | 'onOrganizationIdChange' | 'onApprove' | 'onDeny'
  > & {
    messages: OAuthDeviceVerificationMessages;
    applicationName: string;
  },
): OAuthDeviceVerificationConfirmation {
  return {
    ...actions,
    oauthApplicationName: request.oauthApplicationName,
    oauthApplicationLogoUrl: request.oauthApplicationLogoUrl,
    scopes: request.scopes
      .filter(item => item.scope !== OFFLINE_ACCESS_SCOPE)
      .map(({ scope, description }) => ({
        scope,
        label:
          scope === PRIVATE_METADATA_SCOPE
            ? fill(m.confirmation.privateMetadata, { applicationName })
            : description || scope,
      })),
    hasOfflineAccess: request.scopes.some(item => item.scope === OFFLINE_ACCESS_SCOPE),
    organizations: request.organizations,
    organizationId,
  };
}
