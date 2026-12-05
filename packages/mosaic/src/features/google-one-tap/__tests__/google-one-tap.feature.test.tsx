import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { tick } from '../../../__tests__/async';
import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { type FakeFapiSeed, serveFapi } from '../../../__tests__/feature/fake-fapi';
import type { FakeOAuthAccount } from '../../../__tests__/feature/fake-fapi/sign-up';
import { fapiClient, fapiEnvironment } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { codeSent, enterCode, environment, signedInSession } from '../../sign-up/__tests__/sign-up.fixtures';
import { SignUp, type SignUpProps } from '../../sign-up/sign-up';
import type { GoogleOneTapProps } from '../google-one-tap';
import { GoogleOneTap } from '../google-one-tap';

const CLIENT_ID = 'google-client-id.apps.googleusercontent.com';
const EMAIL = 'happy@mocker.test';
const PAGE = '/pricing?plan=pro';
const NEW_USER: FakeOAuthAccount = { emailAddress: EMAIL, firstName: 'Happy', lastName: 'Mocker' };
const EXISTING_USER: FakeOAuthAccount = { existingUser: { emailAddress: EMAIL } };
const UNVERIFIED_EMAIL_USER: FakeOAuthAccount = { ...NEW_USER, emailVerified: false };
const PAGE_URL = encodeURIComponent(`${window.location.origin}${PAGE}`);

interface GisPrompt {
  client_id: string;
  callback: (response: { credential: string }) => void;
  itp_support?: boolean;
  cancel_on_tap_outside?: boolean;
  auto_select?: boolean;
  use_fedcm_for_prompt?: boolean;
}

function stubGoogle() {
  const initialize = vi.fn<(prompt: GisPrompt) => void>();
  const prompt = vi.fn();
  const cancel = vi.fn();
  vi.stubGlobal('google', { accounts: { id: { initialize, prompt, cancel } } });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  return {
    initialize,
    prompt,
    cancel,
    prompted: () => waitFor(() => expect(prompt).toHaveBeenCalled()),
    choose: async (credential: string) => {
      await waitFor(() => expect(prompt).toHaveBeenCalled());
      act(() => initialize.mock.calls[0][0].callback({ credential }));
    },
  };
}

function oneTapEnvironment(clientId: string | null = CLIENT_ID, overrides: Parameters<typeof environment>[0] = {}) {
  return environment({
    ...overrides,
    display_config: { ...fapiEnvironment().display_config, google_one_tap_client_id: clientId ?? undefined },
  });
}

function visit(path: string) {
  const original = window.location.href;
  window.history.replaceState(null, '', path);
  onTestFinished(() => window.history.replaceState(null, '', original));
}

async function renderOneTap(
  accounts: Record<string, FakeOAuthAccount>,
  {
    props = {},
    seed = {},
    page = PAGE,
    options = {},
  }: {
    props?: GoogleOneTapProps;
    seed?: FakeFapiSeed;
    page?: string;
    options?: Parameters<typeof renderWithClerk>[1];
  } = {},
) {
  visit(page);
  const google = stubGoogle();
  const fapi = serveFapi({
    environment: oneTapEnvironment(),
    ...seed,
    signUp: { ...seed.signUp, googleOneTap: accounts },
  });
  const view = await renderWithClerk(<GoogleOneTap {...props} />, {
    signInUrl: '/sign-in',
    signUpUrl: '/sign-up',
    ...options,
  });
  return { ...view, fapi, google };
}

async function handOff(accounts: Record<string, FakeOAuthAccount>, options?: Parameters<typeof renderOneTap>[1]) {
  const view = await renderOneTap(accounts, options);
  await view.google.choose(Object.keys(accounts)[0]);
  await waitFor(() => expect(view.navigate).toHaveBeenCalled());
  return { ...view, handedOffTo: view.navigate.mock.calls[0][0] };
}

async function openOnSignUpPage(
  first: Awaited<ReturnType<typeof handOff>>,
  props: SignUpProps,
  options?: Parameters<typeof renderWithClerk>[1],
) {
  first.unmount();
  resetAuthSignals();
  visit(first.handedOffTo);
  const second = await renderWithClerk(<SignUp {...props} />, {
    signInUrl: '/sign-in',
    signUpUrl: '/sign-up',
    ...options,
  });
  return { ...second, user: userEvent.setup() };
}

const SIGN_UP_PAGES: Array<{ routing: string; props: SignUpProps }> = [
  { routing: 'path', props: { routing: 'path', path: '/sign-up' } },
  { routing: 'hash', props: { routing: 'hash' } },
];

const needsUsername = (overrides: FakeFapiSeed = {}): FakeFapiSeed => ({
  environment: oneTapEnvironment(CLIENT_ID, { attributes: { username: { required: true } } }),
  ...overrides,
});

describe('GoogleOneTap', () => {
  describe('prompting', () => {
    it('prompts once with the instance client id and leaves the GIS options it is not given to Google', async () => {
      const { google } = await renderOneTap({});

      await google.prompted();

      expect(google.initialize).toHaveBeenCalledTimes(1);
      const options = google.initialize.mock.calls[0][0];
      expect(options).toMatchObject({ client_id: CLIENT_ID, auto_select: false });
      expect(options.itp_support).toBeUndefined();
      expect(options.cancel_on_tap_outside).toBeUndefined();
      expect(options.use_fedcm_for_prompt).toBeUndefined();
      expect(google.prompt).toHaveBeenCalledTimes(1);
    });

    it('passes the GIS options it is given', async () => {
      const { google } = await renderOneTap(
        {},
        {
          props: { itpSupport: false, cancelOnTapOutside: false, fedCmSupport: false },
        },
      );

      await google.prompted();

      expect(google.initialize.mock.calls[0][0]).toMatchObject({
        itp_support: false,
        cancel_on_tap_outside: false,
        use_fedcm_for_prompt: false,
      });
    });

    it('does not load Google while a user is signed in', async () => {
      const { google } = await renderOneTap({}, { seed: { client: fapiClient([signedInSession]) } });

      await tick();

      expect(google.initialize).not.toHaveBeenCalled();
      expect(google.prompt).not.toHaveBeenCalled();
    });

    it('does not load Google when the instance has no One Tap client id', async () => {
      visit(PAGE);
      const google = stubGoogle();
      serveFapi({ environment: oneTapEnvironment(null) });
      await renderWithClerk(<GoogleOneTap />);

      await tick();

      expect(google.initialize).not.toHaveBeenCalled();
      expect(google.prompt).not.toHaveBeenCalled();
    });

    it('cancels the prompt when it unmounts', async () => {
      const { google, unmount } = await renderOneTap({});
      await google.prompted();

      unmount();

      expect(google.cancel).toHaveBeenCalledTimes(1);
    });
  });

  describe('signing up a new user', () => {
    it('creates the user and stays on the current page', async () => {
      const { fapi, google, navigate, clerk } = await renderOneTap({ token_new: NEW_USER });

      await google.choose('token_new');

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining(PAGE)));
      expect(fapi.signUp.creations.map(body => body.get('strategy'))).toEqual(['google_one_tap']);
      expect(clerk.session?.id).toBe(fapi.client.sessions[0].id);
    });
  });

  describe('handing a sign-up that needs more to the sign-up page', () => {
    it.each([
      {
        needs: 'a missing field',
        account: NEW_USER,
        seed: needsUsername(),
        to: `/sign-up#/continue?sign_up_force_redirect_url=${PAGE_URL}`,
      },
      {
        needs: 'a missing field and an email code',
        account: UNVERIFIED_EMAIL_USER,
        seed: needsUsername(),
        to: `/sign-up#/continue?sign_up_force_redirect_url=${PAGE_URL}`,
      },
      {
        needs: 'an email code',
        account: UNVERIFIED_EMAIL_USER,
        seed: {},
        to: '/sign-up#/verify-email-address',
      },
      {
        needs: 'a Protect check and a missing field',
        account: NEW_USER,
        seed: needsUsername({ signUp: { protectChecks: 1 } }),
        to: '/sign-up#/protect-check',
      },
    ])('sends a sign-up that needs $needs to the URL legacy sends it to', async ({ account, seed, to }) => {
      const { handedOffTo, navigate, clerk } = await handOff({ token_new: account }, { seed });

      expect(handedOffTo).toBe(to);
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(clerk.session).toBeNull();
    });

    it('puts the sign-up force redirect URL in the continue URL', async () => {
      const { handedOffTo } = await handOff(
        { token_new: NEW_USER },
        { seed: needsUsername(), props: { signUpForceRedirectUrl: '/welcome' } },
      );

      expect(handedOffTo).toBe(
        `/sign-up#/continue?sign_up_force_redirect_url=${encodeURIComponent(`${window.location.origin}/welcome`)}`,
      );
    });
  });

  describe('finishing the sign-up on a sign-up page at the URL it was handed to', () => {
    it.each(SIGN_UP_PAGES)(
      'asks for the missing fields, then lands on the force redirect URL, in $routing routing',
      async ({ props }) => {
        const first = await handOff({ token_new: NEW_USER }, { seed: needsUsername() });
        const { user, navigate, clerk } = await openOnSignUpPage(first, props);

        expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
        await user.type(screen.getByRole('textbox', { name: 'Username' }), 'happy');
        await user.click(screen.getByRole('button', { name: 'Continue' }));

        await waitFor(() => expect(navigate).toHaveBeenCalledWith(PAGE));
        expect(first.fapi.signUp.creations).toHaveLength(1);
        expect(first.fapi.signUp.updates.map(body => body.get('username'))).toEqual(['happy']);
        expect(clerk.session?.id).toBe(first.fapi.client.sessions[0].id);
      },
    );

    it.each(SIGN_UP_PAGES)(
      'asks for the missing fields before the email code, then lands on the force redirect URL, in $routing routing',
      async ({ props }) => {
        const first = await handOff({ token_new: UNVERIFIED_EMAIL_USER }, { seed: needsUsername() });
        const { user, navigate, clerk } = await openOnSignUpPage(first, props);

        expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
        expect(first.fapi.signUp.preparations).toEqual([]);
        await user.type(screen.getByRole('textbox', { name: 'Username' }), 'happy');
        await user.click(screen.getByRole('button', { name: 'Continue' }));
        expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
        await enterCode(user);

        await waitFor(() => expect(navigate).toHaveBeenCalledWith(PAGE));
        expect(first.fapi.signUp.creations).toHaveLength(1);
        expect(first.fapi.signUp.preparations).toEqual(['email_code']);
        expect(clerk.session?.id).toBe(first.fapi.client.sessions[0].id);
      },
    );

    it.each(SIGN_UP_PAGES)(
      'sends one email code and lands where the sign-up page lands, in $routing routing',
      async ({ props }) => {
        const first = await handOff({ token_new: UNVERIFIED_EMAIL_USER });
        const { user, navigate, clerk } = await openOnSignUpPage(first, props, {
          signUpFallbackRedirectUrl: '/welcome',
        });

        expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
        await codeSent();
        expect(first.fapi.signUp.preparations).toEqual(['email_code']);
        await enterCode(user);

        await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
        expect(first.fapi.signUp.creations).toHaveLength(1);
        expect(first.fapi.signUp.preparations).toEqual(['email_code']);
        expect(clerk.session?.id).toBe(first.fapi.client.sessions[0].id);
      },
    );

    it.each(SIGN_UP_PAGES)(
      'runs the Protect check, asks for the missing fields, then lands where the sign-up page lands, in $routing routing',
      async ({ props }) => {
        const first = await handOff({ token_new: NEW_USER }, { seed: needsUsername({ signUp: { protectChecks: 1 } }) });
        const { user, navigate, clerk } = await openOnSignUpPage(first, props, {
          signUpFallbackRedirectUrl: '/welcome',
        });

        await user.click(await screen.findByRole('button', { name: 'I am human' }));
        expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
        await user.type(screen.getByRole('textbox', { name: 'Username' }), 'happy');
        await user.click(screen.getByRole('button', { name: 'Continue' }));

        await waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
        expect(first.fapi.signUp.creations).toHaveLength(1);
        expect(first.fapi.signUp.proofTokens).toHaveLength(1);
        expect(clerk.session?.id).toBe(first.fapi.client.sessions[0].id);
      },
    );
  });

  describe('signing in an existing user', () => {
    it('signs the user in and stays on the current page', async () => {
      const { fapi, google, navigate, clerk } = await renderOneTap({ token_existing: EXISTING_USER });

      await google.choose('token_existing');

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining(PAGE)));
      expect(fapi.signUp.creations).toHaveLength(0);
      expect(clerk.session?.id).toBe(fapi.client.sessions[0].id);
    });

    it.each([
      { signInStatus: 'needs_first_factor', to: `/sign-in#/factor-one?sign_in_force_redirect_url=${PAGE_URL}` },
      { signInStatus: 'needs_second_factor', to: `/sign-in#/factor-two?sign_in_force_redirect_url=${PAGE_URL}` },
      { signInStatus: 'needs_new_password', to: '/sign-in#/reset-password' },
      { signInStatus: 'needs_protect_check', to: '/sign-in#/protect-check' },
    ] as const)('sends a sign-in that $signInStatus to the URL legacy sends it to', async ({ signInStatus, to }) => {
      const { handedOffTo, navigate, clerk } = await handOff({
        token_existing: { existingUser: { emailAddress: EMAIL, signInStatus } },
      });

      expect(handedOffTo).toBe(to);
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(clerk.session).toBeNull();
    });
  });

  describe("handing off to the sign-in and sign-up URLs from Clerk's options", () => {
    it.each([
      {
        needs: 'a sign-in that needs a first factor',
        account: { existingUser: { emailAddress: EMAIL, signInStatus: 'needs_first_factor' } },
        seed: {},
        to: `/login#/factor-one?sign_in_force_redirect_url=${PAGE_URL}`,
      },
      {
        needs: 'a sign-in that needs a new password',
        account: { existingUser: { emailAddress: EMAIL, signInStatus: 'needs_new_password' } },
        seed: {},
        to: '/sign-in#/reset-password',
      },
      {
        needs: 'a sign-up that needs a missing field',
        account: NEW_USER,
        seed: needsUsername(),
        to: `/register#/continue?sign_up_force_redirect_url=${PAGE_URL}`,
      },
      {
        needs: 'a sign-up that needs an email code',
        account: UNVERIFIED_EMAIL_USER,
        seed: {},
        to: '/sign-up#/verify-email-address',
      },
    ] satisfies Array<{ needs: string; account: FakeOAuthAccount; seed: FakeFapiSeed; to: string }>)(
      'sends $needs to the URL legacy sends it to',
      async ({ account, seed, to }) => {
        const { handedOffTo } = await handOff(
          { token_x: account },
          { seed, options: { signInUrl: '/login', signUpUrl: '/register' } },
        );

        expect(handedOffTo).toBe(to);
      },
    );

    it('goes to the task on the sign-in URL from the options', async () => {
      const { google, navigate } = await renderOneTap(
        { token_x: EXISTING_USER },
        {
          seed: { signUp: { sessionTasks: [{ key: 'choose-organization' }] } },
          options: { signInUrl: '/login', signUpUrl: '/register' },
        },
      );

      await google.choose('token_x');

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(navigate.mock.calls).toEqual([['/login#/tasks/choose-organization']]);
    });
  });

  describe('landing after signing in or up', () => {
    it.each([
      {
        name: 'the sign-up force redirect URL after a sign-up',
        account: NEW_USER,
        props: { signUpForceRedirectUrl: '/welcome', signInForceRedirectUrl: '/dashboard' },
        to: '/welcome',
      },
      {
        name: 'the sign-in force redirect URL after a sign-in',
        account: EXISTING_USER,
        props: { signUpForceRedirectUrl: '/welcome', signInForceRedirectUrl: '/dashboard' },
        to: '/dashboard',
      },
    ])('lands on $name', async ({ account, props, to }) => {
      const { google, navigate } = await renderOneTap({ token_x: account }, { props });

      await google.choose('token_x');

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining(to)));
      expect(navigate).not.toHaveBeenCalledWith(expect.stringContaining(PAGE));
    });

    it.each([
      { name: "Clerk's force redirect URL after a sign-up", account: NEW_USER, props: {}, to: '/home' },
      { name: "Clerk's force redirect URL after a sign-in", account: EXISTING_USER, props: {}, to: '/home' },
      {
        name: "the prop's force redirect URL over Clerk's",
        account: EXISTING_USER,
        props: { signInForceRedirectUrl: '/dashboard' },
        to: '/dashboard',
      },
    ])('lands on $name', async ({ account, props, to }) => {
      const { google, navigate } = await renderOneTap(
        { token_x: account },
        { props, options: { signInForceRedirectUrl: '/home', signUpForceRedirectUrl: '/home' } },
      );

      await google.choose('token_x');

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(navigate.mock.calls).toEqual([[to]]);
    });

    it.each([
      { flow: 'sign-up', account: NEW_USER },
      { flow: 'sign-in', account: EXISTING_USER },
    ])("stays on the current page after a $flow when Clerk's options set fallback URLs", async ({ account }) => {
      const { google, navigate } = await renderOneTap(
        { token_x: account },
        { options: { signInFallbackRedirectUrl: '/home', signUpFallbackRedirectUrl: '/home' } },
      );

      await google.choose('token_x');

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(navigate.mock.calls).toEqual([[PAGE]]);
    });

    it('lands on the current page when its query has a redirect_url, as legacy does', async () => {
      const page = `${PAGE}&redirect_url=%2Felsewhere`;
      const { google, navigate } = await renderOneTap({ token_x: NEW_USER }, { page });

      await google.choose('token_x');

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(navigate.mock.calls).toEqual([[page]]);
    });

    it.each([
      { flow: 'sign-up', account: NEW_USER, to: '/sign-up#/tasks/choose-organization' },
      { flow: 'sign-in', account: EXISTING_USER, to: '/sign-in#/tasks/choose-organization' },
    ])('goes to the task on the $flow page when the session has one', async ({ account, to }) => {
      const { google, navigate } = await renderOneTap(
        { token_x: account },
        { seed: { signUp: { sessionTasks: [{ key: 'choose-organization' }] } } },
      );

      await google.choose('token_x');

      await waitFor(() => expect(navigate).toHaveBeenCalled());
      expect(navigate.mock.calls).toEqual([[to]]);
    });
  });

  describe('failing', () => {
    it('logs a rejected token and goes nowhere', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { google, navigate, clerk } = await renderOneTap({});

      await google.choose('token_unknown');

      await waitFor(() =>
        expect(error).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({ errors: [expect.objectContaining({ code: 'google_one_tap_token_invalid' })] }),
        ),
      );
      expect(navigate).not.toHaveBeenCalled();
      expect(clerk.session).toBeNull();
    });
  });
});
