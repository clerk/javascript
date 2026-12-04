import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { tick } from '../../../__tests__/async';
import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { type FakeFapiSeed, serveFapi } from '../../../__tests__/feature/fake-fapi';
import type { FakeOAuthAccount } from '../../../__tests__/feature/fake-fapi/sign-up';
import { fapiClient, fapiEnvironment } from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { environment, signedInSession } from '../../sign-up/__tests__/sign-up.fixtures';
import { SignUp } from '../../sign-up/sign-up';
import type { GoogleOneTapProps } from '../google-one-tap';
import { GoogleOneTap } from '../google-one-tap';

const CLIENT_ID = 'google-client-id.apps.googleusercontent.com';
const EMAIL = 'happy@mocker.test';
const PAGE = '/pricing?plan=pro';
const NEW_USER: FakeOAuthAccount = { emailAddress: EMAIL, firstName: 'Happy', lastName: 'Mocker' };
const EXISTING_USER: FakeOAuthAccount = { existingUser: { emailAddress: EMAIL } };
const MFA_USER: FakeOAuthAccount = { existingUser: { emailAddress: EMAIL, signInStatus: 'needs_second_factor' } };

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
  { props = {}, seed = {} }: { props?: GoogleOneTapProps; seed?: FakeFapiSeed } = {},
) {
  visit(PAGE);
  const google = stubGoogle();
  const fapi = serveFapi({ environment: oneTapEnvironment(), ...seed, signUp: { googleOneTap: accounts } });
  const view = await renderWithClerk(<GoogleOneTap {...props} />, { signInUrl: '/sign-in', signUpUrl: '/sign-up' });
  return { ...view, fapi, google };
}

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

    it('finishes the same sign-up on the sign-up page when it needs more fields', async () => {
      const seed = { environment: oneTapEnvironment(CLIENT_ID, { attributes: { username: { required: true } } }) };
      const first = await renderOneTap({ token_new: NEW_USER }, { seed });

      await first.google.choose('token_new');

      await waitFor(() => expect(first.navigate).toHaveBeenCalled());
      const resume = new URL(first.navigate.mock.calls[0][0], window.location.origin);
      expect(resume.pathname).toBe('/sign-up');
      expect(resume.searchParams.get('__clerk_mosaic_sign_up')).toBe('resume');
      expect(first.clerk.session).toBeNull();

      first.unmount();
      resetAuthSignals();
      window.history.replaceState(null, '', `${resume.pathname}${resume.search}`);
      const second = await renderWithClerk(<SignUp />, { signInUrl: '/sign-in', signUpUrl: '/sign-up' });
      const user = userEvent.setup();

      expect(await screen.findByRole('heading', { name: 'Fill in missing fields' })).toBeInTheDocument();
      await user.type(screen.getByRole('textbox', { name: 'Username' }), 'happy');
      await user.click(screen.getByRole('button', { name: 'Continue' }));

      await waitFor(() => expect(second.navigate).toHaveBeenCalledWith(expect.stringContaining(PAGE)));
      expect(first.fapi.signUp.creations).toHaveLength(1);
      expect(first.fapi.signUp.updates).toHaveLength(1);
      expect(first.fapi.signUp.updates[0].get('username')).toBe('happy');
      expect(second.clerk.session?.id).toBe(first.fapi.client.sessions[0].id);
    });
  });

  describe('signing in an existing user', () => {
    it('signs the user in and stays on the current page', async () => {
      const { fapi, google, navigate, clerk } = await renderOneTap({ token_existing: EXISTING_USER });

      await google.choose('token_existing');

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining(PAGE)));
      expect(fapi.signUp.creations).toHaveLength(0);
      expect(clerk.session?.id).toBe(fapi.client.sessions[0].id);
    });

    it('sends a user with a second factor to the sign-in page to finish it', async () => {
      const { google, navigate, clerk } = await renderOneTap({ token_mfa: MFA_USER });

      await google.choose('token_mfa');

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringMatching(/\/sign-in#\/factor-two/)));
      expect(clerk.session).toBeNull();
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
