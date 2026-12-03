import { useEffect, useState } from 'react';

import { usePendingAction } from '../../../hooks/use-pending-action';
import { useResendSeconds } from '../../../hooks/use-resend-seconds';
import type { ErrorDescription } from '../../../localization';
import { useErrorText } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { ErrorInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import { CODE_RESEND_SECONDS, isResendUnlocked, resendUnlockTime } from '../../../utils/verification';
import type { SignUpVerifyScreen } from '../sign-up.types';

interface CodeContext {
  sendCode: () => Promise<void>;
  resendAvailableAt: number | undefined;
  error: ErrorDescription | undefined;
}

type CodeEvent = { type: 'SEND' } | { type: 'RESEND' } | { type: 'ALREADY_SENT' };

const code = setup<CodeContext, CodeEvent>();

const clearError = code.assign(() => ({ error: undefined }));

const startCooldown = code.assign(() => ({ resendAvailableAt: resendUnlockTime(CODE_RESEND_SECONDS) }));

const codeMachine = code.createMachine({
  id: 'signUpCode',
  initial: 'idle',
  context: {
    sendCode: () => Promise.resolve(),
    resendAvailableAt: undefined,
    error: undefined,
  },
  states: {
    idle: {
      on: { SEND: 'sending', RESEND: 'sending', ALREADY_SENT: { target: 'sent', actions: startCooldown } },
    },
    sending: {
      invoke: code.fromPromise(context => context.sendCode(), {
        onDone: { target: 'sent', actions: startCooldown },
        onError: {
          target: 'sent',
          actions: code.assign<ErrorInvokeEvent>((_, event) => ({ error: toLocalizableError(event.error) })),
        },
      }),
    },
    sent: {
      on: {
        RESEND: {
          target: 'sending',
          guard: context => isResendUnlocked(context.resendAvailableAt),
          actions: clearError,
        },
      },
    },
  },
});

type SignUpVerifyOptions = Pick<SignUpVerifyScreen, 'verification' | 'onNext' | 'isPending' | 'globalErrorMessage'>;

export function useSignUpVerifyController({
  verification,
  onNext,
  isPending: isFlowPending,
  globalErrorMessage,
}: SignUpVerifyOptions) {
  const { send: sendCode } = verification;
  const [neededCodeOnArrival] = useState(verification.needsCode);
  const [value, setValue] = useState('');
  const actions = usePendingAction<'code'>();
  const errorText = useErrorText();
  const [snapshot, send] = useMachine(codeMachine, { context: { sendCode } });
  const resendSeconds = useResendSeconds(snapshot.context.resendAvailableAt, CODE_RESEND_SECONDS);

  useEffect(() => {
    send({ type: neededCodeOnArrival ? 'SEND' : 'ALREADY_SENT' });
  }, [neededCodeOnArrival, send]);

  const isPending = actions.isPending || isFlowPending;
  const submit = (submitted: string) =>
    void actions.run('code', async () => onNext(await verification.verify(submitted)));

  return {
    value,
    onValueChange: setValue,
    onSubmit: () => submit(value),
    onComplete: submit,
    isPending,
    canEditIdentifier: !isPending && snapshot.value !== 'sending',
    errorMessage: actions.error,
    globalErrorMessage: snapshot.context.error ? errorText(snapshot.context.error) : globalErrorMessage,
    onResend: () => send({ type: 'RESEND' }),
    canResend: snapshot.value === 'sent' && resendSeconds === 0 && !isPending,
    resendRemainingSeconds: resendSeconds || undefined,
  };
}
