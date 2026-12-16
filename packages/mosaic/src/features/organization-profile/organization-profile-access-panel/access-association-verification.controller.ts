import { useForm } from '../../../components/form';
import type { ErrorDescription } from '../../../localization';
import { fill, useErrorText, useMessages } from '../../../localization';
import { setup } from '../../../machine/setup';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import type { AccessPolicy } from './organization-profile-access-panel.types';

interface AssociationVerificationContext {
  domain: string | null;
  email: string;
  resendError?: ErrorDescription;
  onResend: (domain: string, email: string) => Promise<void>;
}

type AssociationVerificationEvent =
  | { type: 'OPEN'; domain: string }
  | { type: 'EMAIL_SENT'; email: string }
  | { type: 'BACK' }
  | { type: 'RESEND' }
  | { type: 'VERIFIED' }
  | { type: 'CLOSE' };

const { createMachine, assign, fromPromise } = setup<AssociationVerificationContext, AssociationVerificationEvent>();

const resetContext = assign(() => ({
  domain: null,
  email: '',
  resendError: undefined,
}));

const associationVerificationMachine = createMachine({
  id: 'accessAssociationVerification',
  initial: 'closed',
  context: {
    domain: null,
    email: '',
    onResend: () => Promise.reject(new Error('onResend not initialized')),
  },
  states: {
    closed: {
      on: {
        OPEN: {
          target: 'email',
          actions: assign((_, e) => ({
            domain: e.domain,
            email: '',
            resendError: undefined,
          })),
        },
      },
    },
    email: {
      on: {
        EMAIL_SENT: {
          target: 'code',
          actions: assign((_, e) => ({
            email: e.email,
            resendError: undefined,
          })),
        },
        CLOSE: {
          target: 'closed',
          actions: resetContext,
        },
      },
    },
    code: {
      on: {
        BACK: {
          target: 'email',
          actions: assign(() => ({ resendError: undefined })),
        },
        RESEND: {
          guard: ctx => Boolean(ctx.domain && ctx.email),
          target: 'resending',
          actions: assign(() => ({ resendError: undefined })),
        },
        VERIFIED: {
          target: 'closed',
          actions: resetContext,
        },
        CLOSE: {
          target: 'closed',
          actions: resetContext,
        },
      },
    },
    resending: {
      invoke: fromPromise(
        ctx => {
          if (!ctx.domain || !ctx.email) {
            return Promise.reject(new Error('Association verification is missing'));
          }
          return ctx.onResend(ctx.domain, ctx.email);
        },
        {
          onDone: {
            target: 'code',
            actions: assign(() => ({ resendError: undefined })),
          },
          onError: {
            target: 'code',
            actions: assign((_, e) => ({ resendError: toLocalizableError(e.error) })),
          },
        },
      ),
    },
  },
});

export function useAssociationVerificationController({
  canVerify,
  canVerifyDomain,
  onPrepare,
  onAttempt,
  onVerified,
}: {
  canVerify: boolean;
  canVerifyDomain: (domainName: string) => boolean;
  onPrepare: (domain: string, email: string) => Promise<void>;
  onAttempt: (domain: string, code: string) => Promise<AccessPolicy | undefined>;
  onVerified: (updated: AccessPolicy | undefined, domain: string) => void;
}) {
  const m = useMessages('organizationProfile').access.policy;
  const errorText = useErrorText();

  const [snapshot, send, actor] = useMachine(associationVerificationMachine, {
    context: {
      onResend: onPrepare,
    },
  });

  const state = snapshot.value;
  const { domain, email, resendError } = snapshot.context;

  const emailForm = useForm<{ email: string }, string | undefined>({
    initialValues: { email: '' },
    fields: {
      email: {
        validate: value => {
          const trimmed = value.trim().toLowerCase();
          if (!trimmed || !domain) {
            return undefined;
          }
          if (!trimmed.endsWith(`@${domain}`) || trimmed.length <= domain.length + 1) {
            return { type: 'error', message: fill(m.emailDomainMismatch, { domain }) };
          }
          return undefined;
        },
      },
    },
    canSubmit: values => {
      const trimmed = values.email.trim().toLowerCase();
      return Boolean(domain && trimmed.endsWith(`@${domain}`) && trimmed.length > domain.length + 1);
    },
    onSubmit: async values => {
      const currentDomain = actor.getSnapshot().context.domain;
      if (!currentDomain) {
        return undefined;
      }
      const trimmed = values.email.trim().toLowerCase();
      await onPrepare(currentDomain, trimmed);
      return trimmed;
    },
    onSuccess: sentEmail => {
      if (sentEmail) {
        send({ type: 'EMAIL_SENT', email: sentEmail });
      }
    },
    errorFallback: m.verifyError,
  });

  const codeForm = useForm<{ code: string }, AccessPolicy | undefined>({
    initialValues: { code: '' },
    canSubmit: values => values.code.trim().length === 6,
    onSubmit: async values => {
      const currentDomain = actor.getSnapshot().context.domain;
      if (!currentDomain) {
        return undefined;
      }
      return onAttempt(currentDomain, values.code.trim());
    },
    onSuccess: updated => {
      const currentDomain = actor.getSnapshot().context.domain;
      if (currentDomain) {
        onVerified(updated, currentDomain);
      }
      send({ type: 'VERIFIED' });
      queueMicrotask(() => {
        emailForm.reset();
        codeForm.reset();
      });
    },
    errorFallback: m.verifyError,
  });

  const isResending = state === 'resending';
  const isBusy = emailForm.isSubmitting || codeForm.isSubmitting || isResending;
  const canClose = !isBusy && actor.can({ type: 'CLOSE' });

  const onOpen = (nextDomain: string) => {
    emailForm.reset();
    codeForm.reset();
    send({ type: 'OPEN', domain: nextDomain });
  };

  const onClose = () => {
    if (!canClose) {
      return;
    }
    send({ type: 'CLOSE' });
  };

  const onBackToEmail = () => {
    if (isBusy) {
      return;
    }
    codeForm.reset();
    send({ type: 'BACK' });
  };

  const onResend = () => {
    if (isBusy) {
      return;
    }
    send({ type: 'RESEND' });
  };

  return {
    canVerify,
    canVerifyDomain,
    domain,
    step: state === 'code' || state === 'resending' ? ('code' as const) : ('email' as const),
    email,
    emailForm,
    codeForm,
    isResending,
    isBusy,
    canClose,
    resendError: resendError ? errorText(resendError, m.verifyError) : undefined,
    onOpen,
    onClose,
    onBackToEmail,
    onResend,
  };
}

export type AssociationVerificationController = ReturnType<typeof useAssociationVerificationController>;
