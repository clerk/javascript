import { useForm } from '../../../components/form';
import { useResendSeconds } from '../../../hooks/use-resend-seconds';
import type { ErrorDescription } from '../../../localization';
import { useErrorText } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { ErrorInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import { CODE_RESEND_SECONDS, isResendUnlocked, resendUnlockTime } from '../../../utils/verification';
import type {
  SignInCodeMethod,
  SignInFactorOneCodeValues,
  SignInFactorOneCodeViewProps,
  SignInResult,
} from '../sign-in.types';
import type { SignInFactorOneScreen } from './sign-in-factor-one.controller';

export interface SignInFactorOneCodeScreen extends SignInFactorOneScreen {
  method: SignInCodeMethod;
  preparedMethodId: string | null;
  onPrepared: (signInId: string | undefined, methodId: string) => void;
}

interface CodeContext {
  needsCode: boolean;
  send: () => Promise<void>;
  resendAvailableAt: number | undefined;
  error: ErrorDescription | undefined;
}

type CodeEvent = { type: 'RESEND' };

const code = setup<CodeContext, CodeEvent>();

const codeMachine = code.createMachine({
  id: 'signInFactorOneCode',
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

export function useSignInFactorOneCodeController({
  factorOne,
  method,
  preparedMethodId,
  onPrepared,
  applicationName,
  isPending,
  globalErrorMessage,
  onSubmit,
  onNext,
  onEditIdentifier,
  onUseAnotherMethod,
}: SignInFactorOneCodeScreen): SignInFactorOneCodeViewProps {
  const errorText = useErrorText();
  const [snapshot, send] = useMachine(codeMachine, {
    context: {
      needsCode: factorOne.needsCode(method, preparedMethodId),
      send: async () => {
        await factorOne.send(method);
        onPrepared(factorOne.signInId, method.id);
      },
    },
  });
  const resendSeconds = useResendSeconds(snapshot.context.resendAvailableAt, CODE_RESEND_SECONDS);
  const form = useForm<SignInFactorOneCodeValues, SignInResult>({
    initialValues: { code: '' },
    onSubmit: ({ code: value }) => {
      onSubmit();
      return factorOne.verify(method, value);
    },
    onSuccess: onNext,
  });
  const sendError = snapshot.context.error;
  const isBusy = form.isSubmitting || isPending;
  const canLeave = !isBusy && snapshot.value !== 'sending';

  return {
    method,
    applicationName,
    form,
    isPending: isBusy,
    canEditIdentifier: canLeave,
    canUseAnotherMethod: canLeave,
    globalErrorMessage: form.error ?? (sendError && errorText(sendError)) ?? globalErrorMessage,
    onResend: () => {
      form.reset();
      send({ type: 'RESEND' });
    },
    canResend: snapshot.value === 'sent' && resendSeconds === 0 && !isBusy,
    resendRemainingSeconds: resendSeconds || undefined,
    onEditIdentifier,
    onUseAnotherMethod,
  };
}
