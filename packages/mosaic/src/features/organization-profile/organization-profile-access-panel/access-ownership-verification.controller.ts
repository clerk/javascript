import type { ErrorDescription } from '../../../localization';
import { useErrorText, useMessages } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { DoneInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import type { OrganizationAccessDomainOwnership } from './organization-profile-access-panel.types';

const OWNERSHIP_POLL_INTERVAL_MS = 10_000;

interface OwnershipVerificationContext {
  domain: string | null;
  challenge: OrganizationAccessDomainOwnership | null;
  error?: ErrorDescription;
  onPrepare: (domain: string) => Promise<OrganizationAccessDomainOwnership>;
  onAttempt: (domain: string) => Promise<OrganizationAccessDomainOwnership>;
  onVerified: (domain: string) => void;
}

type OwnershipVerificationEvent = { type: 'OPEN'; domain: string } | { type: 'CLOSE' };

const { createMachine, assign, fromPromise } = setup<OwnershipVerificationContext, OwnershipVerificationEvent>();

const resetContext = assign(() => ({
  domain: null,
  challenge: null,
  error: undefined,
}));

const ownershipVerificationMachine = createMachine({
  id: 'accessOwnershipVerification',
  initial: 'closed',
  context: {
    domain: null,
    challenge: null,
    onPrepare: () => Promise.reject(new Error('onPrepare not initialized')),
    onAttempt: () => Promise.reject(new Error('onAttempt not initialized')),
    onVerified: () => undefined,
  },
  states: {
    closed: {
      on: {
        OPEN: {
          target: 'preparing',
          actions: assign((_, e) => ({
            domain: e.domain,
            challenge: null,
            error: undefined,
          })),
        },
      },
    },
    preparing: {
      invoke: fromPromise(
        ctx => {
          if (!ctx.domain) {
            return Promise.reject(new Error('Domain is missing'));
          }
          return ctx.onPrepare(ctx.domain);
        },
        {
          onDone: [
            {
              guard: (_, e: DoneInvokeEvent<OrganizationAccessDomainOwnership>) => e.output.ownershipVerified,
              target: 'closed',
              actions: [
                ctx => {
                  if (ctx.domain) {
                    ctx.onVerified(ctx.domain);
                  }
                },
                resetContext,
              ],
            },
            {
              target: 'challenge',
              actions: assign<DoneInvokeEvent<OrganizationAccessDomainOwnership>>((_, e) => ({
                challenge: e.output,
                error: undefined,
              })),
            },
          ],
          onError: {
            target: 'challenge',
            actions: assign((_, e) => ({
              error: toLocalizableError(e.error),
            })),
          },
        },
      ),
    },
    challenge: {
      after: {
        [OWNERSHIP_POLL_INTERVAL_MS]: {
          guard: ctx => Boolean(ctx.domain && ctx.challenge && !ctx.challenge.ownershipVerified),
          target: 'attempting',
          actions: assign(() => ({ error: undefined })),
        },
      },
      on: {
        CLOSE: {
          target: 'closed',
          actions: resetContext,
        },
      },
    },
    attempting: {
      on: {
        CLOSE: {
          target: 'closed',
          actions: resetContext,
        },
      },
      invoke: fromPromise(
        ctx => {
          if (!ctx.domain) {
            return Promise.reject(new Error('Domain is missing'));
          }
          return ctx.onAttempt(ctx.domain);
        },
        {
          onDone: [
            {
              guard: (_, e: DoneInvokeEvent<OrganizationAccessDomainOwnership>) => e.output.ownershipVerified,
              target: 'closed',
              actions: [
                ctx => {
                  if (ctx.domain) {
                    ctx.onVerified(ctx.domain);
                  }
                },
                resetContext,
              ],
            },
            {
              target: 'challenge',
              actions: assign<DoneInvokeEvent<OrganizationAccessDomainOwnership>>((_, e) => ({
                challenge: e.output,
                error: undefined,
              })),
            },
          ],
          onError: {
            target: 'challenge',
            actions: assign((_, e) => ({
              error: toLocalizableError(e.error),
            })),
          },
        },
      ),
    },
  },
});

export function useOwnershipVerificationController({
  canVerify,
  onPrepare,
  onAttempt,
  onVerified,
}: {
  canVerify: boolean;
  onPrepare: (domain: string) => Promise<OrganizationAccessDomainOwnership>;
  onAttempt: (domain: string) => Promise<OrganizationAccessDomainOwnership>;
  onVerified: (domain: string) => void;
}) {
  const m = useMessages('organizationProfile').access.policy;
  const errorText = useErrorText();

  const [snapshot, send, actor] = useMachine(ownershipVerificationMachine, {
    context: {
      onPrepare,
      onAttempt,
      onVerified,
    },
  });

  const state = snapshot.value;
  const { domain, challenge, error } = snapshot.context;
  const isLoading = state === 'preparing';
  const isAttempting = state === 'attempting';
  const isPending = isLoading || isAttempting;

  return {
    canVerify,
    domain,
    challenge,
    isLoading,
    isAttempting,
    isPending,
    canClose: actor.can({ type: 'CLOSE' }),
    error: error ? errorText(error, m.verifyError) : undefined,
    onOpen: (nextDomain: string) => send({ type: 'OPEN', domain: nextDomain }),
    onClose: () => send({ type: 'CLOSE' }),
  };
}

export type OwnershipVerificationController = ReturnType<typeof useOwnershipVerificationController>;
