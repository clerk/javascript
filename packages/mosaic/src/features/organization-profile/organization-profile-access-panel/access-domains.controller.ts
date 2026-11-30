import { useRef, useState } from 'react';

import { useForm } from '../../../components/form';
import { useListRemovalFocus } from '../../../hooks/use-list-removal-focus';
import type { ErrorDescription } from '../../../localization';
import { useErrorText, useMessages } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { DoneInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import type { AccessDnsRecord, AccessDomain, AccessDomainVerificationData, AccessPolicy } from './access.types';
import { isDomain } from './access.utils';

interface VerificationContext {
  domain: string | null;
  dnsRecord: AccessDnsRecord | null;
  verificationMissing: boolean;
  error: ErrorDescription | undefined;
  prepare?: (domain: string) => Promise<AccessDnsRecord | null>;
  verify?: (domain: string) => Promise<boolean>;
  onVerified: (domain: string) => void;
}

type VerificationEvent = { type: 'START'; domain: string } | { type: 'CHECK' } | { type: 'CLOSE' };

const { createMachine, assign, fromPromise } = setup<VerificationContext, VerificationEvent>();

const resetVerification = {
  domain: null,
  dnsRecord: null,
  verificationMissing: false,
  error: undefined,
};

const domainVerificationMachine = createMachine({
  initial: 'idle',
  context: {
    ...resetVerification,
    onVerified: () => undefined,
  },
  states: {
    idle: {
      on: {
        START: [
          {
            guard: context => Boolean(context.prepare),
            target: 'preparing',
            actions: assign((_, event) => ({ ...resetVerification, domain: event.domain })),
          },
          {
            target: 'record',
            actions: assign((_, event) => ({ ...resetVerification, domain: event.domain })),
          },
        ],
      },
    },
    preparing: {
      invoke: fromPromise(
        context => (context.prepare && context.domain ? context.prepare(context.domain) : Promise.resolve(null)),
        {
          onDone: [
            {
              guard: (_, event) => event.output === null,
              target: 'idle',
              actions: [
                context => {
                  if (context.domain) {
                    context.onVerified(context.domain);
                  }
                },
                assign(() => resetVerification),
              ],
            },
            {
              target: 'record',
              actions: assign<DoneInvokeEvent<AccessDnsRecord | null>>((_, event) => ({ dnsRecord: event.output })),
            },
          ],
          onError: {
            target: 'record',
            actions: assign((_, event) => ({ error: toLocalizableError(event.error) })),
          },
        },
      ),
    },
    record: {
      on: {
        CHECK: {
          guard: context => Boolean(context.verify && context.domain),
          target: 'verifying',
          actions: assign(() => ({ verificationMissing: false, error: undefined })),
        },
        CLOSE: {
          target: 'idle',
          actions: assign(() => resetVerification),
        },
      },
    },
    verifying: {
      invoke: fromPromise(
        context => (context.verify && context.domain ? context.verify(context.domain) : Promise.resolve(false)),
        {
          onDone: [
            {
              guard: (_, event) => Boolean(event.output),
              target: 'idle',
              actions: [
                context => {
                  if (context.domain) {
                    context.onVerified(context.domain);
                  }
                },
                assign(() => resetVerification),
              ],
            },
            {
              target: 'record',
              actions: assign(() => ({ verificationMissing: true })),
            },
          ],
          onError: {
            target: 'record',
            actions: assign((_, event) => ({ error: toLocalizableError(event.error) })),
          },
        },
      ),
    },
  },
});

export interface UseAccessDomainsControllerParams {
  data: AccessDomainVerificationData;
  policy: AccessPolicy;
  isSubmitting: boolean;
  onDomainsChange: (domains: AccessDomain[]) => void;
}

export function useAccessDomainsController({
  data,
  policy,
  isSubmitting,
  onDomainsChange,
}: UseAccessDomainsControllerParams) {
  const m = useMessages('organizationProfile').access;
  const errorText = useErrorText();
  const [addingDomain, setAddingDomain] = useState(false);
  const addDomainRef = useRef<HTMLButtonElement | null>(null);

  const [state, send, actor] = useMachine(domainVerificationMachine, {
    context: {
      prepare: data.onPrepareDomain,
      verify: data.onVerifyDomain,
      onVerified: domain =>
        onDomainsChange(policy.domains.map(item => (item.name === domain ? { ...item, verified: true } : item))),
    },
  });

  const domainForm = useForm({
    initialValues: { name: '' },
    fields: {
      name: {
        validate: value => {
          const name = value.trim().toLowerCase();
          if (!isDomain(name)) {
            return { type: 'error', message: m.invalidDomain };
          }
          const existingDomains = [
            ...policy.domains,
            ...(data.defaultPolicy && data.defaultPolicy.id !== policy.id ? data.defaultPolicy.domains : []),
            ...data.policies.filter(item => item.id !== policy.id).flatMap(item => item.domains),
          ];
          if (existingDomains.some(domain => domain.name === name)) {
            return { type: 'error', message: m.duplicateDomain };
          }
          return undefined;
        },
      },
    },
    onSubmit: ({ name }) => {
      onDomainsChange([...policy.domains, { name: name.trim().toLowerCase(), verified: false }]);
      return Promise.resolve();
    },
    onSuccess: () => setAddingDomain(false),
  });

  const domainRemoval = useListRemovalFocus({
    ids: policy.domains.map(domain => domain.name),
    fallback: () => addDomainRef.current,
    onRemove: isSubmitting ? undefined : name => onDomainsChange(policy.domains.filter(domain => domain.name !== name)),
  });

  const isVerifying = state.value === 'preparing' || state.value === 'verifying';
  const verificationError = state.context.error ? errorText(state.context.error, m.verifyError) : undefined;

  return {
    addingDomain,
    domainForm,
    addDomainRef,
    registerDomainTrigger: domainRemoval.registerTrigger,
    onRemoveDomain: (name: string) => {
      void domainRemoval.remove(name).then(() => domainRemoval.finalFocus()?.focus());
    },
    onAddDomain: () => {
      domainForm.reset();
      setAddingDomain(true);
    },
    onDomainOpenChange: (open: boolean) => {
      if (!domainForm.isSubmitting) {
        setAddingDomain(open);
      }
    },
    canVerifyDomain: Boolean(data.onVerifyDomain),
    verifyingDomain: state.context.domain,
    dnsRecord: state.context.dnsRecord,
    verificationError,
    verificationMissing: state.context.verificationMissing,
    isVerifying,
    canCheckDomain:
      !isVerifying && (!data.onPrepareDomain || state.context.dnsRecord !== null) && actor.can({ type: 'CHECK' }),
    onVerifyDomain: (name: string) => {
      send({ type: 'START', domain: name });
    },
    onVerifyOpenChange: (open: boolean) => {
      if (!open && !isVerifying) {
        send({ type: 'CLOSE' });
      }
    },
    onCheckDomain: () => {
      if (!isVerifying) {
        send({ type: 'CHECK' });
      }
    },
  };
}

export type AccessDomainsController = ReturnType<typeof useAccessDomainsController>;
