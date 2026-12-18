import { navigateToNextStepSignUp } from '@clerk/shared/internal/clerk-js/navigateToNextStepSignUp';
import type { SignUpResource, Web3Strategy } from '@clerk/shared/types';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState, useSyncExternalStore } from 'react';
import { onTestFinished } from 'vitest';

import { type FakeFapiSeed, serveFapi, VERIFICATION_CODE } from '../../../__tests__/feature/fake-fapi';
import { fapiEnvironment, type FapiEnvironmentOverrides, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { mfaEnvironment } from '../../user-profile/user-profile-mfa-section/__tests__/mfa-feature-setup';
import { useVirtualWrite } from '../../../routing/owner-registry';
import type { RouterAdapter } from '../../../routing/router-adapter';
import { SignUp, type SignUpProps } from '../sign-up';

export const EMAIL = 'alice@example.com';
export const OTHER_EMAIL = 'alice@acme.test';
export const signedInSession = fapiSession({ id: 'sess_existing', user: fapiUser({ id: 'user_existing' }) });
export const PASSWORD = 'correct-horse-battery';
export const SHORT_PASSWORD = 'abc123';

export function environment({ attributes, ...overrides }: FapiEnvironmentOverrides = {}) {
  return fapiEnvironment({
    attributes: { email_address: { required: true }, password: { required: true }, ...attributes },
    ...overrides,
  });
}

/** The sign-up instance with a second factor, which Clerk needs before it asks a new user to set one up. */
export function mfaSignUpEnvironment() {
  const mfa = mfaEnvironment();
  mfa.user_settings.attributes.email_address.required = true;
  mfa.user_settings.attributes.password.required = true;
  return mfa;
}

export function web3Environment(
  firstFactors: readonly Web3Strategy[] = ['web3_metamask_signature'],
  { attributes: { web3_wallet: wallet, ...attributes } = {}, ...overrides }: FapiEnvironmentOverrides = {},
) {
  const base = environment({
    attributes: { email_address: { enabled: false }, password: { enabled: false }, ...attributes },
    ...overrides,
  });
  const { user_settings } = base;
  return {
    ...base,
    user_settings: {
      ...user_settings,
      attributes: {
        ...user_settings.attributes,
        web3_wallet: {
          ...user_settings.attributes.web3_wallet,
          enabled: true,
          required: true,
          used_for_first_factor: true,
          first_factors: [...firstFactors],
          verifications: [...firstFactors],
          verify_at_sign_up: true,
          ...wallet,
        },
      },
    },
  };
}

export function minimumPasswordLength(min_length: number) {
  return environment({
    user_settings: { password_settings: { ...fapiEnvironment().user_settings.password_settings, min_length } },
  });
}

export async function renderSignUp(
  seed: FakeFapiSeed = {},
  props: SignUpProps = {},
  options?: Parameters<typeof renderWithClerk>[1],
) {
  const fapi = serveFapi({ environment: environment(), ...seed });
  const view = await renderWithClerk(<SignUp {...props} />, options);
  const user = userEvent.setup();
  return { ...view, fapi, user };
}

export function RouteProbe() {
  const write = useVirtualWrite();
  return (
    <>
      <button
        type='button'
        onClick={() => write('/sign-up', [])}
      >
        Open the start route
      </button>
      <button
        type='button'
        onClick={() => write('/sign-up', ['verify-email-address'])}
      >
        Open the verify route
      </button>
      <button
        type='button'
        onClick={() => write('/sign-up', ['continue'])}
      >
        Open the continue route
      </button>
      <button
        type='button'
        onClick={() => write('/sign-up', ['enterprise-connections'])}
      >
        Open the enterprise connections route
      </button>
      <button
        type='button'
        onClick={() => write('/sign-up', ['choose-wallet'])}
      >
        Open the wallet chooser route
      </button>
    </>
  );
}

export function OpenOnClick({ children }: { children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  return opened ? (
    children
  ) : (
    <button
      type='button'
      onClick={() => setOpened(true)}
    >
      Open sign-up
    </button>
  );
}

export async function legacyNextStepRoute(signUp: SignUpResource): Promise<string> {
  let target = '';
  await navigateToNextStepSignUp({
    signUp,
    continueSignUpUrl: 'continue',
    verifyEmailAddressUrl: 'verify-email-address',
    verifyPhoneNumberUrl: 'verify-phone-number',
    signUpProtectCheckUrl: 'protect-check',
    enterpriseConnectionsUrl: 'enterprise-connections',
    navigate: to => {
      target = to;
      return Promise.resolve();
    },
  });
  return target;
}

export async function renderSignUpWithRouteProbe(seed: FakeFapiSeed = {}) {
  const fapi = serveFapi({ environment: environment(), ...seed });
  const view = await renderWithClerk(
    <>
      <SignUp />
      <RouteProbe />
    </>,
  );
  const user = userEvent.setup();
  await screen.findByRole('heading', { name: 'Create your account' });
  return { ...view, fapi, user };
}

export function visitWithQuery(query: string) {
  const original = window.location.href;
  window.history.replaceState(null, '', query);
  onTestFinished(() => window.history.replaceState(null, '', original));
}

export function linkBack(route: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('l.sign-up', route);
  return url.toString();
}

export const emailField = () => screen.getByRole('textbox', { name: 'Email address' });
export const passwordField = () => screen.getByLabelText('Password', { selector: 'input' });
export const continueButton = () => screen.getByRole('button', { name: 'Continue' });

export async function submitStart(user: ReturnType<typeof userEvent.setup>, email = EMAIL) {
  await user.type(await screen.findByRole('textbox', { name: 'Email address' }), email);
  await user.type(passwordField(), PASSWORD);
  await user.click(continueButton());
}

export async function passProtectCheck(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('heading', { name: 'Verifying your request' });
  await user.click(await screen.findByRole('button', { name: 'I am human' }));
}

export function lateHostRouter() {
  let pathname = window.location.pathname;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  function usePathname() {
    return useSyncExternalStore(subscribe, () => pathname);
  }
  const adapter: RouterAdapter = { usePathname };
  const catchUp = () =>
    act(() => {
      pathname = window.location.pathname;
      listeners.forEach(listener => listener());
    });
  return { adapter, catchUp };
}

export function watchFor(appeared: () => boolean) {
  let seen = false;
  const observer = new MutationObserver(() => {
    seen ||= appeared();
  });
  observer.observe(document.body, { attributes: true, childList: true, subtree: true });
  return () => {
    observer.disconnect();
    return seen;
  };
}

export const watchForHeading = (name: string | RegExp) =>
  watchFor(() => screen.queryByRole('heading', { name }) !== null);

export const codeSent = () => screen.findByRole('button', { name: /^Resend \(\d+\)$/ });

export async function enterCode(user: ReturnType<typeof userEvent.setup>, code = VERIFICATION_CODE) {
  await codeSent();
  await user.click(screen.getByRole('textbox', { name: 'Verification code' }));
  await user.keyboard(code);
}
