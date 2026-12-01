import { applicationLogo } from '@clerk/mosaic/blocks/application-logo';
import { useForm } from '@clerk/mosaic/components/form';
import type { SignInProvider } from '@clerk/mosaic/features/sign-in';
import type {
  SignUpDetails,
  SignUpDetailsScreen,
  SignUpEmailLinkScreen,
  SignUpScreen,
  SignUpValues,
  SignUpVerifyScreen,
  SignUpViewProps,
} from '@clerk/mosaic/features/sign-up';
import { SignUpEmailLink, SignUpProtect, SignUpVerify, SignUpView } from '@clerk/mosaic/features/sign-up';
import { useRef, useState } from 'react';

import { useTestTurnstile } from '@/lib/test-turnstile';
import type { StoryMeta } from '@/lib/types';

export { default as __source } from './sign-up.stories?raw';

export const meta: StoryMeta = {
  group: 'Authentication',
  status: 'wip',
  title: 'SignUp',
  label: 'Sign up',
  source: 'packages/mosaic/src/features/sign-up/sign-up.view.tsx',
};

const APPLICATION_NAME = 'Acme';
const APPLICATION_LOGO = applicationLogo({
  logoImageUrl: 'https://avatars.githubusercontent.com/u/49538330?v=4',
  applicationName: APPLICATION_NAME,
  homeUrl: 'https://example.com',
});
const EMAIL = 'new@acme.com';
const PHONE = '+1 555 555 0123';

const socialProviders: SignInProvider[] = [
  { id: 'oauth_google', name: 'Google', iconUrl: 'https://img.clerk.com/static/google.svg' },
  { id: 'oauth_github', name: 'GitHub', iconUrl: 'https://img.clerk.com/static/github.svg', monochromeIcon: true },
];

const walletProviders: SignInProvider[] = [
  { id: 'web3_metamask_signature', name: 'MetaMask', iconUrl: 'https://img.clerk.com/static/metamask.svg' },
  { id: 'web3_solana_signature', name: 'Solana', iconUrl: 'https://img.clerk.com/static/solana.svg' },
];

const whatsApp: SignInProvider = {
  id: 'whatsapp',
  name: 'WhatsApp',
  iconUrl: 'https://img.clerk.com/static/whatsapp.svg',
};

const emptyValues: SignUpValues = {
  identifier: '',
  emailAddress: '',
  phoneNumber: '',
  password: '',
  code: '',
  backupCode: '',
  firstName: '',
  lastName: '',
  username: '',
  newPassword: '',
  confirmPassword: '',
  signOutOfOtherSessions: true,
  legalAccepted: false,
};

const startStep: SignUpDetails = {
  purpose: 'start',
  fields: {
    firstName: { required: true },
    lastName: { required: true },
    emailAddress: { required: true },
    password: { required: true },
  },
};

const legalConsent = { termsUrl: 'https://acme.com/terms', privacyPolicyUrl: 'https://acme.com/privacy' };

const noop = () => undefined;

function verifyScreen(target: string): SignUpVerifyScreen {
  return {
    verification: {
      target,
      needsCode: false,
      send: () => Promise.resolve(),
      verify: () => Promise.resolve({ type: 'unknown' }),
    },
    onNext: noop,
    isPending: false,
    onEditIdentifier: noop,
  };
}

const emailLinkScreen: SignUpEmailLinkScreen = {
  link: {
    target: EMAIL,
    send: () => Promise.resolve(),
    wait: () => ({ outcome: new Promise(noop), cancel: noop }),
  },
  onNext: noop,
  isPending: false,
  onEditIdentifier: noop,
};

type DetailsOverrides = Partial<Omit<SignUpDetailsScreen, 'form'>>;

type ScreenOverrides = Partial<
  Omit<SignUpViewProps, 'screen' | 'start' | 'continue' | 'alternativePhone' | 'applicationName' | 'applicationLogo'>
>;

function ScreenPanel({
  screen,
  identifier = '',
  start,
  continue: continueDetails,
  alternativePhone,
  ...overrides
}: ScreenOverrides & {
  screen: SignUpScreen;
  identifier?: string;
  start?: DetailsOverrides;
  continue?: DetailsOverrides;
  alternativePhone?: Pick<NonNullable<SignUpViewProps['alternativePhone']>, 'channel' | 'legalConsent'>;
}) {
  const form = useForm<SignUpValues>({
    initialValues: { ...emptyValues, emailAddress: identifier },
    onSubmit: () => Promise.resolve(),
  });
  const details: SignUpDetailsScreen = {
    step: startStep,
    socialProviders,
    onSelectProvider: noop,
    form,
    onSubmit: event => event.preventDefault(),
    isPending: false,
    isDisabled: false,
    onSignIn: noop,
  };

  return (
    <SignUpView
      screen={screen}
      applicationName={APPLICATION_NAME}
      applicationLogo={APPLICATION_LOGO}
      start={{ ...details, ...start }}
      continue={{ ...details, ...continueDetails }}
      verifyEmail={
        <SignUpVerify
          channel='email'
          {...verifyScreen(EMAIL)}
        />
      }
      verifyPhone={
        <SignUpVerify
          channel='phone'
          {...verifyScreen(PHONE)}
        />
      }
      restricted={{ onSignIn: noop }}
      protectCheck={null}
      startOver={{ isPending: false, onStartOver: noop }}
      alternativePhone={
        alternativePhone
          ? {
              ...alternativePhone,
              form,
              onSubmit: event => event.preventDefault(),
              isPending: false,
              isDisabled: false,
              onCancel: noop,
            }
          : undefined
      }
      {...overrides}
    />
  );
}

export function Default() {
  return <ScreenPanel screen='start' />;
}

export function StartSocialOnly() {
  return (
    <ScreenPanel
      screen='start'
      start={{ step: { purpose: 'start', fields: {} } }}
    />
  );
}

export function StartFormOnly() {
  return (
    <ScreenPanel
      screen='start'
      start={{ socialProviders: [] }}
    />
  );
}

export function StartInvitation() {
  return (
    <ScreenPanel
      screen='start'
      identifier='invited@acme.com'
      start={{
        socialProviders: [],
        step: {
          purpose: 'start',
          fields: {
            firstName: { required: true },
            lastName: { required: true },
            emailAddress: { required: true, disabled: true },
            password: { required: true },
          },
        },
      }}
    />
  );
}

export function StartEmailOrPhone() {
  const [active, setActive] = useState<'emailAddress' | 'phoneNumber'>('emailAddress');

  return (
    <ScreenPanel
      screen='start'
      start={{
        socialProviders: [],
        step: {
          purpose: 'start',
          fields: { [active]: { required: true }, password: { required: true } },
          nextField: active === 'emailAddress' ? 'phoneNumber' : 'emailAddress',
        },
        onSwitchField: () => setActive(current => (current === 'emailAddress' ? 'phoneNumber' : 'emailAddress')),
      }}
    />
  );
}

export function StartLegalConsent() {
  return (
    <ScreenPanel
      screen='start'
      identifier={EMAIL}
      start={{
        socialProviders: [],
        step: {
          purpose: 'start',
          fields: { emailAddress: { required: true }, password: { required: true } },
          legalConsent,
        },
      }}
    />
  );
}

export function StartCaptcha() {
  const ref = useRef<HTMLDivElement>(null);
  useTestTurnstile(() => ref.current?.querySelector<HTMLElement>('.cl-captcha'));
  return (
    <div ref={ref}>
      <ScreenPanel screen='start' />
    </div>
  );
}

export function StartWallets() {
  return (
    <ScreenPanel
      screen='start'
      start={{ socialProviders: [...socialProviders, ...walletProviders] }}
    />
  );
}

export function StartProviderPending() {
  return (
    <ScreenPanel
      screen='start'
      start={{ pendingProviderId: 'oauth_google', isDisabled: true }}
    />
  );
}

export function Continue() {
  return (
    <ScreenPanel
      screen='continue'
      continue={{
        socialProviders: [],
        step: {
          purpose: 'continue',
          fields: { username: { required: true }, phoneNumber: { required: true }, password: { required: true } },
        },
      }}
    />
  );
}

export function ContinueLegalConsentOnly() {
  return (
    <ScreenPanel
      screen='continue'
      continue={{ step: { purpose: 'continue', fields: {}, legalConsent } }}
    />
  );
}

export function ContinueNoFields() {
  return (
    <ScreenPanel
      screen='continue'
      continue={{ socialProviders: [], step: { purpose: 'continue', fields: {} } }}
    />
  );
}

export function Restricted() {
  return (
    <ScreenPanel
      screen='restricted'
      restricted={{ onSignIn: noop, onEmailSupport: noop }}
    />
  );
}

export function Waitlist() {
  return (
    <ScreenPanel
      screen='waitlist'
      restricted={{ onSignIn: noop, onJoinWaitlist: noop }}
    />
  );
}

export function AlternativePhone() {
  return (
    <ScreenPanel
      screen='alternativePhone'
      alternativePhone={{ channel: whatsApp }}
    />
  );
}

export function AlternativePhoneLegalConsent() {
  return (
    <ScreenPanel
      screen='alternativePhone'
      alternativePhone={{ channel: whatsApp, legalConsent }}
    />
  );
}

export function VerifyEmail() {
  return <ScreenPanel screen='verifyEmail' />;
}

export function VerifyPhone() {
  return <ScreenPanel screen='verifyPhone' />;
}

export function VerifyPhoneAlternativeChannel() {
  return (
    <ScreenPanel
      screen='verifyPhone'
      verifyPhone={
        <SignUpVerify
          channel='phone'
          {...verifyScreen(PHONE)}
          verification={{ ...verifyScreen(PHONE).verification, provider: 'WhatsApp' }}
        />
      }
    />
  );
}

export function VerifyEmailLink() {
  return (
    <ScreenPanel
      screen='verifyEmail'
      verifyEmail={<SignUpEmailLink {...emailLinkScreen} />}
    />
  );
}

export function EmailLinkSignedUp() {
  return (
    <ScreenPanel
      screen='emailLinkStatus'
      emailLinkStatus={{ status: 'signed-in' }}
    />
  );
}

const enterpriseConnections = {
  options: [
    { id: 'acme-okta', name: 'Acme Okta', iconUrl: 'https://img.clerk.com/static/okta.svg', monochromeIcon: true },
    { id: 'acme-google', name: 'Acme Google Workspace', iconUrl: 'https://img.clerk.com/static/google.svg' },
  ],
  onSelectConnection: noop,
  onCancel: noop,
};

export function EnterpriseConnections() {
  return (
    <ScreenPanel
      screen='enterpriseConnections'
      enterpriseConnections={enterpriseConnections}
    />
  );
}

export function EnterpriseConnectionsPending() {
  return (
    <ScreenPanel
      screen='enterpriseConnections'
      enterpriseConnections={{ ...enterpriseConnections, pendingConnectionId: 'acme-okta' }}
    />
  );
}

export function EnterpriseConnectionsError() {
  return (
    <ScreenPanel
      screen='enterpriseConnections'
      enterpriseConnections={{
        ...enterpriseConnections,
        globalErrorMessage: 'Something went wrong. Please try again.',
      }}
    />
  );
}

export function Wallets() {
  return (
    <ScreenPanel
      screen='wallets'
      wallets={{
        options: [
          { id: 'phantom', name: 'Phantom', iconUrl: 'https://img.clerk.com/static/phantom.svg' },
          { id: 'metamask', name: 'MetaMask', iconUrl: 'https://img.clerk.com/static/metamask.svg' },
        ],
        isDisabled: false,
        onSelectWallet: noop,
        onBack: noop,
      }}
    />
  );
}

export function WalletsSingle() {
  return (
    <ScreenPanel
      screen='wallets'
      wallets={{
        options: [{ id: 'phantom', name: 'Phantom', iconUrl: 'https://img.clerk.com/static/phantom.svg' }],
        isDisabled: false,
        onSelectWallet: noop,
        onBack: noop,
      }}
    />
  );
}

export function WalletsLoading() {
  return (
    <ScreenPanel
      screen='wallets'
      wallets={{ options: [], loading: true, isDisabled: false, onSelectWallet: noop, onBack: noop }}
    />
  );
}

export function WalletsNone() {
  return (
    <ScreenPanel
      screen='wallets'
      wallets={{ options: [], isDisabled: false, onSelectWallet: noop, onBack: noop }}
    />
  );
}

export function Loading() {
  return <ScreenPanel screen='loading' />;
}

export function StartOver() {
  return <ScreenPanel screen='startOver' />;
}

export function StartOverPending() {
  return (
    <ScreenPanel
      screen='startOver'
      startOver={{ isPending: true, onStartOver: noop }}
    />
  );
}

export function StartOverError() {
  return (
    <ScreenPanel
      screen='startOver'
      startOver={{
        isPending: false,
        globalErrorMessage: 'Something went wrong. Please try again.',
        onStartOver: noop,
      }}
    />
  );
}

export function ProtectCheck() {
  return (
    <ScreenPanel
      screen='protectCheck'
      protectCheck={
        <SignUpProtect
          protect={{ challengeId: 'ptk_story', resolve: () => new Promise(noop) }}
          expiredReloads={{ current: 0 }}
          onNext={noop}
          isPending={false}
        />
      }
    />
  );
}

export function ActionBlocked() {
  return (
    <ScreenPanel
      screen='actionBlocked'
      actionBlocked={{ linkUrl: 'https://acme.com/support', linkText: 'Contact support', traceId: 'trc_2x7Hq9LmP4' }}
    />
  );
}
