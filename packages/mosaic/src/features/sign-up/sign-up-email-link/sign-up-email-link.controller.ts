import { useEffect, useRef } from 'react';

import { useResendSeconds } from '../../../hooks/use-resend-seconds';
import type { ErrorDescription } from '../../../localization';
import { useErrorText } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { DoneInvokeEvent, ErrorInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import { isResendUnlocked, resendUnlockTime } from '../../../utils/verification';
import type { SignUpCreateResult, SignUpEmailLinkOutcome } from '../sign-up.model';
import type { SignUpEmailLinkScreen } from '../sign-up.types';

const LINK_RESEND_SECONDS = 60;

interface LinkContext {
  sendLink: () => Promise<void>;
  waitForLink: () => Promise<SignUpEmailLinkOutcome>;
  stopWaiting: () => void;
  onVerified: (result: SignUpCreateResult) => void;
  resendAvailableAt: number | undefined;
  error: ErrorDescription | undefined;
}

type LinkEvent = { type: 'SEND' } | { type: 'RESEND' };

const link = setup<LinkContext, LinkEvent>();

const startCooldown = link.assign(() => ({ resendAvailableAt: resendUnlockTime(LINK_RESEND_SECONDS) }));

const fail = link.assign<ErrorInvokeEvent>((_, event) => ({ error: toLocalizableError(event.error) }));

const resend = {
  target: 'sending' as const,
  guard: (context: LinkContext) => isResendUnlocked(context.resendAvailableAt),
  actions: link.assign(() => ({ error: undefined })),
};

export const linkMachine = link.createMachine({
  id: 'signUpEmailLink',
  initial: 'idle',
  context: {
    sendLink: () => Promise.resolve(),
    waitForLink: () => Promise.resolve({ type: 'expired' }),
    stopWaiting: () => {},
    onVerified: () => {},
    resendAvailableAt: undefined,
    error: undefined,
  },
  states: {
    idle: {
      on: { SEND: 'sending' },
    },
    sending: {
      invoke: link.fromPromise(context => context.sendLink(), {
        onDone: { target: 'waiting', actions: startCooldown },
        onError: { target: 'failed', actions: [fail, startCooldown] },
      }),
    },
    waiting: {
      // A host's <Activity> cancels the wait when it hides the screen and sends SEND again when it
      // shows it. Re-entering `waiting` starts a new wait without sending another link.
      on: { SEND: 'waiting', RESEND: resend },
      exit: context => context.stopWaiting(),
      invoke: link.fromPromise(context => context.waitForLink(), {
        onDone: [
          { target: 'expired', guard: (_, event) => event.output.type === 'expired' },
          {
            target: 'verified',
            actions: (context: LinkContext, event: DoneInvokeEvent<SignUpEmailLinkOutcome>) => {
              if (event.output.type === 'verified') {
                context.onVerified(event.output.result);
              }
            },
          },
        ],
        onError: { target: 'failed', actions: fail },
      }),
    },
    expired: {
      on: { RESEND: resend },
    },
    failed: {
      on: { RESEND: resend },
    },
    verified: {
      on: { RESEND: resend },
    },
  },
});

type SignUpEmailLinkOptions = Pick<SignUpEmailLinkScreen, 'link' | 'onNext' | 'isPending' | 'globalErrorMessage'>;

export function useSignUpEmailLinkController({
  link: { send: sendLink, wait },
  onNext,
  isPending: isFlowPending,
  globalErrorMessage,
}: SignUpEmailLinkOptions) {
  const errorText = useErrorText();
  const cancelWait = useRef<() => void>(undefined);
  const [snapshot, send] = useMachine(linkMachine, {
    context: {
      sendLink,
      waitForLink: () => {
        const waiting = wait();
        cancelWait.current = waiting.cancel;
        return waiting.outcome;
      },
      stopWaiting: () => cancelWait.current?.(),
      onVerified: onNext,
    },
  });
  const resendSeconds = useResendSeconds(snapshot.context.resendAvailableAt, LINK_RESEND_SECONDS);
  useEffect(() => {
    send({ type: 'SEND' });
  }, [send]);

  useEffect(() => () => cancelWait.current?.(), []);

  const isPending = isFlowPending || snapshot.value === 'sending';

  return {
    isPending,
    isExpired: snapshot.value === 'expired',
    globalErrorMessage: snapshot.context.error ? errorText(snapshot.context.error) : globalErrorMessage,
    onResend: () => send({ type: 'RESEND' }),
    canResend: snapshot.value !== 'idle' && resendSeconds === 0 && !isPending,
    resendRemainingSeconds: resendSeconds || undefined,
  };
}
