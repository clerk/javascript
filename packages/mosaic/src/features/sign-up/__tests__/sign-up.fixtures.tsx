import type { Web3Strategy } from '@clerk/shared/types';
import { screen } from '@testing-library/react';
import { onTestFinished } from 'vitest';

import { type FakeFapiSeed, serveFapi, VERIFICATION_CODE } from '../../../__tests__/feature/fake-fapi';
import { fapiEnvironment, type FapiEnvironmentOverrides, fapiSession, fapiUser } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { click, query, type } from '../../../__tests__/testing';
import { useVirtualWrite } from '../../../routing/owner-registry';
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
  return { ...view, fapi };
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

export async function renderSignUpWithRouteProbe(seed: FakeFapiSeed = {}) {
  const fapi = serveFapi({ environment: environment(), ...seed });
  const view = await renderWithClerk(
    <>
      <SignUp />
      <RouteProbe />
    </>,
  );
  await query.heading.wait('Create your account');
  return { ...view, fapi };
}

export function visitWithQuery(query: string) {
  const original = window.location.href;
  window.history.replaceState(null, '', query);
  onTestFinished(() => window.history.replaceState(null, '', original));
}

export const emailField = () => query.textbox('Email address');
export const passwordField = () => screen.getByLabelText('Password', { selector: 'input' });
export const continueButton = () => query.button('Continue');

export async function submitStart(email = EMAIL) {
  await type(email, await query.textbox.wait('Email address'));
  await type(PASSWORD, passwordField());
  await click(continueButton());
}

export async function passProtectCheck() {
  await query.heading.wait('Verifying your request');
  await click(await query.button.wait('I am human'));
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

export const codeSent = () => query.button.wait(/^Resend \(\d+\)$/);

export async function enterCode(code = VERIFICATION_CODE) {
  await codeSent();
  await click(query.textbox('Verification code'));
  await type(code);
}
