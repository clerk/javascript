import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import { useInsertionEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { type FakeFapiSeed, serveFapi, worker } from '../../../__tests__/feature/fake-fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignUp } from '../sign-up';
import { environment } from './sign-up.fixtures';

const GOOGLE = {
  enabled: true,
  required: false,
  authenticatable: true,
  strategy: 'oauth_google' as const,
  name: 'Google',
  logo_url: null,
};
const TEST_PAGE = window.location.pathname;
const EMAIL = 'existing@example.com';

afterEach(() => {
  window.history.replaceState(null, '', TEST_PAGE);
});

const socialEnvironment = () => environment({ user_settings: { social: { oauth_google: GOOGLE } } });

async function startWithGoogle(seed: FakeFapiSeed, ui: ReactElement) {
  const fapi = serveFapi({ environment: socialEnvironment(), ...seed });
  const first = await renderWithClerk(ui);
  const leave = vi.spyOn(first.clerk, '__internal_windowNavigate').mockImplementation(() => {});
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /Google/ }));
  await waitFor(() => expect(leave).toHaveBeenCalled());
  return { fapi, first };
}

async function returnFromGoogleToAnotherPage(
  fapi: ReturnType<typeof serveFapi>,
  first: Awaited<ReturnType<typeof renderWithClerk>>,
) {
  const started = [...fapi.signUp.creations, ...fapi.signUp.updates].filter(body => body.has('redirect_url'));
  const callback = new URL(started.at(-1)?.get('redirect_url') ?? '');
  first.unmount();
  resetAuthSignals();
  fapi.signUp.returnFromOAuth();
  const second = await renderWithClerk(<div />, { signInFallbackRedirectUrl: '/home' });
  return { second, callback: `${callback.pathname}${callback.search}${callback.hash}` };
}

// What Next's App Router does on a client-side navigation: the address bar gets the URL in an
// insertion effect of the commit that mounts the page, so that commit's render cannot see it.
function WritesAddressBarAsItCommits({ url, children }: { url: string; children: ReactNode }) {
  useInsertionEffect(() => {
    window.history.pushState(null, '', url);
  }, [url]);
  return <>{children}</>;
}

function countSignInPosts() {
  const posts: string[] = [];
  const listener = ({ request }: { request: Request }) => {
    if (request.method === 'POST' && new URL(request.url).pathname === '/v1/client/sign_ins') {
      posts.push(request.url);
    }
  };
  worker.events.on('request:start', listener);
  return { posts, stop: () => worker.events.removeListener('request:start', listener) };
}

describe('a virtual sign-up that a host router mounts on the way to an OAuth return, whose link that commit cannot see', () => {
  it('transfers the account once and signs in', async () => {
    const { fapi, first } = await startWithGoogle(
      { signUp: { oauth: { oauth_google: { existingUser: { emailAddress: EMAIL } } } } },
      <SignUp />,
    );
    const { second, callback } = await returnFromGoogleToAnotherPage(fapi, first);
    const counter = countSignInPosts();
    second.rerender(
      <WritesAddressBarAsItCommits url={callback}>
        <SignUp />
      </WritesAddressBarAsItCommits>,
    );

    await waitFor(() => expect(second.navigate).toHaveBeenCalledWith('/home'));
    await new Promise(resolve => setTimeout(resolve, 500));
    counter.stop();

    expect(counter.posts).toHaveLength(1);
    expect(fapi.signUp.transfers).toHaveLength(1);
    expect(second.navigate).toHaveBeenCalledTimes(1);
  });
});
