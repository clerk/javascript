import { describe, expect, it } from 'vitest';

import { RedirectUrls } from '../redirectUrls';
import { buildSignInUrls } from '../signInUrls';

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
  props?: Parameters<typeof buildSignInUrls>[0]['props'];
  options?: Parameters<typeof buildSignInUrls>[0]['options'];
  query?: Record<string, string>;
}) {
  return buildSignInUrls({
    props,
    options,
    displayConfig,
    queryParams: query,
    redirectUrls: new RedirectUrls({}, {}, query),
  });
}

describe('buildSignInUrls', () => {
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

  it('prefers the signUpUrl and waitlistUrl props over the app options', () => {
    const built = urls({
      props: { signUpUrl: '/props-register', waitlistUrl: '/props-join' },
      options: { signUpUrl: '/register', waitlistUrl: '/join' },
    });

    expect(built.signUpUrl).toBe(`${origin}/props-register`);
    expect(built.waitlistUrl).toBe(`${origin}/props-join`);
  });

  it('uses the path of a path-routed sign-in as the sign-in URL, and ignores it in other routing modes', () => {
    expect(urls({ props: { routing: 'path', path: '/login-here' }, options: { signInUrl: '/login' } }).signInUrl).toBe(
      `${origin}/login-here`,
    );
    expect(urls({ props: { routing: 'hash', path: '/login-here' }, options: { signInUrl: '/login' } }).signInUrl).toBe(
      `${origin}/login`,
    );
  });

  it('adds no hash when the page has no query', () => {
    const built = urls({ options: { signUpUrl: '/sign-up', waitlistUrl: '/waitlist' } });

    expect(built.signUpUrl).toBe(`${origin}/sign-up`);
    expect(built.waitlistUrl).toBe(`${origin}/waitlist`);
  });

  it("carries the page's query, with a relative redirect_url made absolute, in each URL's hash", () => {
    const built = urls({
      options: { signUpUrl: '/sign-up', waitlistUrl: '/waitlist' },
      query: { redirect_url: '/from-redirect-url' },
    });
    const redirect = encodeURIComponent(`${origin}/from-redirect-url`);

    expect(built.signUpUrl).toBe(`${origin}/sign-up#/?redirect_url=${redirect}`);
    expect(built.waitlistUrl).toBe(`${origin}/waitlist#/?redirect_url=${redirect}`);
  });
});
