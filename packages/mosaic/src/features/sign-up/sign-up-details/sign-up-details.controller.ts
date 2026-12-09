import { DEBOUNCE_MS } from '@clerk/shared/internal/clerk-js/constants';
import type { PhoneCodeChannel, Web3Strategy } from '@clerk/shared/types';
import { useState } from 'react';

import type { AuthProvider } from '../../../blocks/auth';
import type { FieldFeedback, FieldsConfig } from '../../../components/form';
import { useForm } from '../../../components/form';
import { useDebouncedAsync } from '../../../hooks/use-debounced-async';
import { usePendingAction } from '../../../hooks/use-pending-action';
import type { SolanaWalletDiscovery } from '../../../hooks/use-solana-wallets';
import type { MosaicMessages } from '../../../localization';
import { useMessages } from '../../../localization';
import { REDIRECT_HOLD_MS } from '../../../utils/redirect';
import type { SignUpCreateResult, SignUpDetailsModel, SignUpDetailsValues, SignUpIdentifier } from '../sign-up.model';
import type {
  SignUpAlternativePhoneScreen,
  SignUpDetails,
  SignUpDetailsScreen,
  SignUpFieldName,
  SignUpFields,
  SignUpValues,
  SignUpWalletsScreen,
} from '../sign-up.types';
import { signUpFieldOrder } from '../sign-up.utils';

const ALTERNATIVE_PHONE_FIELDS: SignUpFields = { phoneNumber: { required: true } };

const emptyValues: SignUpValues = {
  firstName: '',
  lastName: '',
  username: '',
  identifier: '',
  emailAddress: '',
  phoneNumber: '',
  password: '',
  code: '',
  backupCode: '',
  newPassword: '',
  confirmPassword: '',
  signOutOfOtherSessions: false,
  legalAccepted: false,
};

function otherIdentifier(identifier: SignUpIdentifier): 'emailAddress' | 'phoneNumber' {
  return identifier === 'phoneNumber' ? 'emailAddress' : 'phoneNumber';
}

function canSwitch(purpose: 'start' | 'continue', details: SignUpDetailsModel): boolean {
  return purpose === 'continue' ? details.continueCanSwitchIdentifier : details.canSwitchIdentifier;
}

function detailsStep(
  purpose: 'start' | 'continue',
  fields: SignUpFields,
  details: SignUpDetailsModel,
  identifier: SignUpIdentifier,
): SignUpDetails {
  return {
    purpose,
    fields,
    nextField: canSwitch(purpose, details) && identifier ? otherIdentifier(identifier) : undefined,
    legalConsent: purpose === 'continue' ? details.continueLegalConsent : details.legalConsent,
  };
}

function requiredFields(
  fieldsFor: (values: SignUpValues) => SignUpFields,
  consentRequired: boolean,
  m: MosaicMessages['signUp'],
): FieldsConfig<SignUpValues> {
  const config: FieldsConfig<SignUpValues> = {};
  for (const name of signUpFieldOrder) {
    config[name] = {
      validate: (value, values) =>
        fieldsFor(values)[name]?.required && value.trim() === ''
          ? { type: 'error', message: m.form.required[name] }
          : undefined,
    };
  }
  if (consentRequired) {
    config.legalAccepted = {
      validate: accepted => (accepted ? undefined : { type: 'error', message: m.legalConsent.required }),
    };
  }
  return config;
}

function detailsValues(
  values: SignUpValues,
  fields: SignUpFields,
  hidden: Partial<Record<SignUpFieldName, string>> = {},
): SignUpDetailsValues {
  const pick = (name: SignUpFieldName) => {
    const field = fields[name];
    if (!field) {
      return hidden[name];
    }
    return field.disabled ? undefined : values[name];
  };
  return {
    emailAddress: pick('emailAddress'),
    phoneNumber: pick('phoneNumber'),
    username: pick('username')?.trim(),
    password: pick('password'),
    firstName: pick('firstName'),
    lastName: pick('lastName'),
    legalAccepted: values.legalAccepted || undefined,
  };
}

interface SignUpDetailsOptions {
  purpose: 'start' | 'continue';
  isBusy: boolean;
  isHeldByProvider: boolean;
  globalErrorMessage?: string;
  onSubmit?: () => void;
  onNext: (result: SignUpCreateResult, origin?: 'provider') => void;
  onSignIn: () => void;
  startEnterpriseSso: () => Promise<SignUpCreateResult | undefined>;
  solanaWallets: SolanaWalletDiscovery;
  walletsInHand: readonly AuthProvider[] | undefined;
  onLeaveWallets: () => void;
}

export function useSignUpDetailsController(
  details: SignUpDetailsModel,
  {
    purpose,
    isBusy,
    isHeldByProvider,
    globalErrorMessage,
    onSubmit,
    onNext,
    onSignIn,
    startEnterpriseSso,
    solanaWallets,
    walletsInHand,
    onLeaveWallets,
  }: SignUpDetailsOptions,
) {
  const [chosenIdentifier, setChosenIdentifier] = useState<SignUpIdentifier | undefined>(undefined);
  const [chosenChannel, setChosenChannel] = useState<PhoneCodeChannel | undefined>(undefined);
  const genericError = useMessages('errors').generic;
  const m = useMessages('signUp');
  const providerActions = usePendingAction<string>();
  const identifier = chosenIdentifier ?? details.initialIdentifier;
  const startFieldsFor = (values: SignUpValues) =>
    details.startFieldsFor(identifier, { hasEmail: values.emailAddress !== '' });
  const continueFields = details.continueFieldsFor(identifier);
  const channel = purpose === 'start' ? chosenChannel : undefined;
  const alternativeChannel = details.alternativeChannels.find(provider => provider.id === channel);
  const fieldsFor = (values: SignUpValues) =>
    alternativeChannel ? ALTERNATIVE_PHONE_FIELDS : purpose === 'continue' ? continueFields : startFieldsFor(values);

  const consentRequired = Boolean(purpose === 'continue' ? details.continueLegalConsent : details.legalConsent);

  const form = useForm<SignUpValues, SignUpCreateResult | undefined>({
    initialValues: { ...emptyValues, ...details.prefill },
    fields: requiredFields(fieldsFor, consentRequired, m),
    onSubmit: async values => {
      onSubmit?.();
      providerActions.reset();
      const submitFields = fieldsFor(values);
      const createIdentifier = alternativeChannel ? 'phoneNumber' : identifier;
      const hidden = purpose === 'start' ? details.startHiddenValuesFor(createIdentifier) : undefined;
      const result =
        purpose === 'continue' || details.inTicketSignUp
          ? await details.update(detailsValues(values, submitFields, hidden))
          : await details.create(
              detailsValues(
                values,
                alternativeChannel
                  ? {
                      ...details.startFieldsFor(createIdentifier, { hasEmail: values.emailAddress !== '' }),
                      ...submitFields,
                    }
                  : submitFields,
                hidden,
              ),
              { channel: alternativeChannel?.id },
            );
      if (result.type !== 'enterprise_sso') {
        return result;
      }
      const connections = await startEnterpriseSso();
      if (connections) {
        return connections;
      }
      await new Promise(resolve => setTimeout(resolve, REDIRECT_HOLD_MS));
      return undefined;
    },
    onSuccess: result => {
      if (result) {
        onNext(result);
      }
    },
  });

  const startFields = startFieldsFor(form.values);
  const fields = fieldsFor(form.values);
  const password = form.values.password;
  const strength = useDebouncedAsync(password, value => details.validatePassword(value), {
    delayMs: DEBOUNCE_MS,
    enabled: Boolean(fields.password) && (password !== '' || form.fields.password.touched),
  });
  const passwordFeedback: FieldFeedback | undefined = strength.isError
    ? { type: 'error', message: genericError }
    : strength.data;
  const isPending = form.isSubmitting || isBusy || providerActions.isPending;
  const pendingProviderId = providerActions.pendingKey ?? (isHeldByProvider ? providerActions.lastKey : undefined);

  const screen: Omit<SignUpDetailsScreen, 'step' | 'onSwitchField' | 'socialProviders' | 'onSelectProvider'> = {
    form,
    onSubmit: form.handleSubmit,
    isPending: isPending && !pendingProviderId,
    isDisabled: isPending,
    globalErrorMessage: providerActions.error ?? form.error ?? globalErrorMessage,
    pendingProviderId,
    passwordFeedback,
    onSignIn,
  };

  const switchChannel = (next: PhoneCodeChannel | undefined) => {
    setChosenChannel(next);
    form.reset(form.values);
  };

  const alternativePhone: SignUpAlternativePhoneScreen | undefined = alternativeChannel
    ? {
        channel: alternativeChannel,
        legalConsent: details.legalConsent,
        form,
        onSubmit: form.handleSubmit,
        isPending,
        isDisabled: isPending,
        globalErrorMessage: form.error ?? globalErrorMessage,
        onCancel: () => switchChannel(undefined),
      }
    : undefined;

  const selectOAuth = (id: string) => {
    const provider = details.oauthProviders.find(oauth => oauth.id === id);
    if (!provider) {
      return;
    }
    void providerActions.run(id, async () => {
      const result = await details.sso(provider.id, {
        legalAccepted: form.values.legalAccepted,
        continueSignUp: purpose === 'continue',
      });
      if (result) {
        onNext(result, 'provider');
        return;
      }
      await new Promise(resolve => setTimeout(resolve, REDIRECT_HOLD_MS));
    });
  };

  const selectWeb3 = (strategy: Web3Strategy, walletName?: string) =>
    void providerActions.run(walletName ?? strategy, async () => {
      const result = await details.web3(strategy, { legalAccepted: form.values.legalAccepted, walletName });
      if (result) {
        onNext(result, 'provider');
      }
    });

  const walletPicker = details.web3Providers.find(provider => provider.walletPicker);
  const wallets: SignUpWalletsScreen | undefined = walletPicker && {
    options:
      solanaWallets.status === 'ready'
        ? solanaWallets.wallets.map(({ name, icon }) => ({ id: name, name, iconUrl: icon }))
        : (walletsInHand ?? []),
    loading: solanaWallets.status === 'loading' && walletsInHand === undefined,
    pendingWalletId: pendingProviderId,
    isDisabled: isPending,
    globalErrorMessage:
      providerActions.error ?? globalErrorMessage ?? (solanaWallets.status === 'error' ? genericError : undefined),
    onSelectWallet: name => selectWeb3(walletPicker.id, name),
    onBack: () => {
      providerActions.reset();
      onLeaveWallets();
    },
  };

  const switchField = (purpose: 'start' | 'continue') =>
    canSwitch(purpose, details) ? () => setChosenIdentifier(otherIdentifier(identifier)) : undefined;

  return {
    alternativePhone,
    start: {
      ...screen,
      step: detailsStep('start', startFields, details, identifier),
      onSwitchField: switchField('start'),
      socialProviders: [...details.oauthProviders, ...details.web3Providers, ...details.alternativeChannels],
      onSelectProvider: (id: string) => {
        const channel = details.alternativeChannels.find(provider => provider.id === id)?.id;
        if (channel) {
          switchChannel(channel);
          return;
        }
        const web3 = details.web3Providers.find(provider => provider.id === id);
        if (web3?.walletPicker) {
          void providerActions.run(web3.id, async () => onNext(await details.listWallets(), 'provider'));
          return;
        }
        if (web3) {
          selectWeb3(web3.id);
          return;
        }
        selectOAuth(id);
      },
    },
    continue: {
      ...screen,
      step: detailsStep('continue', continueFields, details, identifier),
      onSwitchField: switchField('continue'),
      socialProviders: details.continueOAuthProviders,
      onSelectProvider: selectOAuth,
    },
    wallets,
    error: form.error,
    leaveChannel: () => switchChannel(undefined),
    adoptInvitation: (emailAddress: string) => form.setValue('emailAddress', emailAddress),
    reset: () => {
      form.reset();
      setChosenChannel(undefined);
    },
    clear: () => {
      form.reset(emptyValues);
      setChosenChannel(undefined);
    },
    clearPassword: () => form.reset(values => ({ ...values, password: '' })),
  };
}
