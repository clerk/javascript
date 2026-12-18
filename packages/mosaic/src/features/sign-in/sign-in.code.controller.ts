import type { UseFormResult } from '../../components/form';
import { useForm } from '../../components/form';
import { useResendSeconds } from '../../hooks/use-resend-seconds';
import type { ErrorDescription } from '../../localization';
import { useErrorText } from '../../localization';
import { setup } from '../../machine/setup';
import type { ErrorInvokeEvent } from '../../machine/types';
import { useMachine } from '../../machine/use-machine';
import { toLocalizableError } from '../../utils/errors';
import { CODE_RESEND_SECONDS, isResendUnlocked, resendUnlockTime } from '../../utils/verification';
import { usePendingSend } from '../auth-flow/use-pending-send';
import type { SignInCodeValues, SignInResult, SignInScreenFlow } from './sign-in.types';

interface CodeContext {
  needsCode: boolean;
  send: () => Promise<void>;
  resendAvailableAt: number | undefined;
  error: ErrorDescription | undefined;
}

type CodeEvent = { type: 'RESEND' };

const code = setup<CodeContext, CodeEvent>();

const codeMachine = code.createMachine({
  id: 'signInCode',
  initial: context => (context.needsCode ? 'sending' : 'sent'),
  context: {
    needsCode: true,
    send: () => Promise.resolve(),
    resendAvailableAt: undefined,
    error: undefined,
  },
  states: {
    sending: {
      invoke: code.fromPromise(context => context.send(), {
        onDone: { target: 'sent' },
        onError: {
          target: 'sent',
          actions: code.assign<ErrorInvokeEvent>((_, event) => ({ error: toLocalizableError(event.error) })),
        },
      }),
    },
    sent: {
      entry: code.assign(() => ({ resendAvailableAt: resendUnlockTime(CODE_RESEND_SECONDS) })),
      on: {
        RESEND: {
          target: 'sending',
          guard: context => isResendUnlocked(context.resendAvailableAt),
          actions: code.assign(() => ({ error: undefined })),
        },
      },
    },
  },
});

interface SignInCodeOptions extends SignInScreenFlow {
  /** Whether opening the card sends a code. */
  needsCode: boolean;
  send: () => Promise<void>;
  verify: (code: string) => Promise<SignInResult>;
}

interface SignInCodeController {
  form: UseFormResult<SignInCodeValues>;
  isPending: boolean;
  isSending: boolean;
  globalErrorMessage?: string;
  onResend: () => void;
  canResend: boolean;
  resendRemainingSeconds?: number;
}

/**
 * A code card of either factor. It sends the code when the card needs one, counts down to Resend and checks what is
 * typed.
 */
export function useSignInCodeController({
  needsCode,
  send,
  verify,
  isPending,
  globalErrorMessage,
  onSubmit,
  onNext,
}: SignInCodeOptions): SignInCodeController {
  const errorText = useErrorText();
  const { sendCode, waitForSend } = usePendingSend(send);
  const [snapshot, sendEvent] = useMachine(codeMachine, {
    context: { needsCode, send: sendCode },
  });
  const resendSeconds = useResendSeconds(snapshot.context.resendAvailableAt, CODE_RESEND_SECONDS);
  const form = useForm<SignInCodeValues, SignInResult | undefined>({
    initialValues: { code: '' },
    onSubmit: async ({ code: value }) => {
      onSubmit();
      // A code typed while the send runs waits for it, Continue pending. If the send fails, its error shows instead.
      return (await waitForSend()) ? verify(value) : undefined;
    },
    onSuccess: result => {
      if (result) {
        onNext(result);
      }
    },
  });
  const sendError = snapshot.context.error;
  const isBusy = form.isSubmitting || isPending;

  return {
    form,
    isPending: isBusy,
    isSending: snapshot.value === 'sending',
    globalErrorMessage: form.error ?? (sendError && errorText(sendError)) ?? globalErrorMessage,
    onResend: () => {
      form.reset();
      sendEvent({ type: 'RESEND' });
    },
    canResend: snapshot.value === 'sent' && resendSeconds === 0 && !isBusy,
    resendRemainingSeconds: resendSeconds || undefined,
  };
}
