import { describe, expect, it } from 'vitest';

import { RedirectUrls } from '../redirectUrls';
import { buildSignUpUrls } from '../signUpUrls';

const origin = window.location.origin;

const displayConfig = {
  signInUrl: 'https://accounts.example.com/sign-in',
  signUpUrl: 'https://accounts.example.com/sign-up',
  waitlistUrl: 'https://accounts.example.com/waitlist',
};

function urls({
  props = {},
  options = {},
  query = {},
}: {
  props?: Parameters<typeof buildSignUpUrls>[0]['props'];
  options?: Parameters<typeof buildSignUpUrls>[0]['options'];
  query?: Record<string, string>;
}) {
  return buildSignUpUrls({
    props,
    options,
    displayConfig,
    queryParams: query,
    redirectUrls: new RedirectUrls({}, {}, query),
  });
}

describe('buildSignUpUrls', () => {
  it('uses the instance URLs when neither the props nor the app options set any', () => {
    expect(urls({})).toEqual(displayConfig);
  });

  it('prefers the app options over the instance URLs', () => {
    expect(urls({ options: { signInUrl: '/login', signUpUrl: '/register', waitlistUrl: '/join' } })).toEqual({
      signInUrl: `${origin}/login`,
      signUpUrl: `${origin}/register`,
      waitlistUrl: `${origin}/join`,
    });
  });

  it('prefers the props over the app options', () => {
    const built = urls({
      props: { signInUrl: '/props-login', waitlistUrl: '/props-join' },
      options: { signInUrl: '/login', waitlistUrl: '/join' },
    });

    expect(built.signInUrl).toBe(`${origin}/props-login`);
    expect(built.waitlistUrl).toBe(`${origin}/props-join`);
  });

  it('uses the path of a path-routed sign-up as the sign-up URL, and ignores it in other routing modes', () => {
    expect(urls({ props: { routing: 'path', path: '/join-us' }, options: { signUpUrl: '/register' } }).signUpUrl).toBe(
      `${origin}/join-us`,
    );
    expect(urls({ props: { routing: 'hash', path: '/join-us' }, options: { signUpUrl: '/register' } }).signUpUrl).toBe(
      `${origin}/register`,
    );
  });

  it("carries the page's query, redirect_url included, in each URL's hash", () => {
    const built = urls({
      options: { signInUrl: '/login', waitlistUrl: '/join' },
      query: { email_address: 'jane@example.com', redirect_url: '/dashboard' },
    });

    expect(built.signInUrl).toBe(
      `${origin}/login#/?email_address=jane%40example.com&redirect_url=${encodeURIComponent(`${origin}/dashboard`)}`,
    );
    expect(built.waitlistUrl).toBe(
      `${origin}/join#/?email_address=jane%40example.com&redirect_url=${encodeURIComponent(`${origin}/dashboard`)}`,
    );
  });
});
