import type { ClerkOptions } from '@clerk/shared/types';
import { describe, expect, it } from 'vitest';

import { signInRedirects } from '../sign-in.redirects';

const DISPLAY_CONFIG = {
  signInUrl: 'https://accounts.acme.test/sign-in',
  signUpUrl: 'https://accounts.acme.test/sign-up',
  waitlistUrl: 'https://accounts.acme.test/waitlist',
};
const VIRTUAL = { routing: 'virtual', path: '/sign-in' } as const;
const DEV_BROWSER_TOKEN = '__clerk_db_jwt';

function clerkWith(options: ClerkOptions = {}) {
  return {
    __internal_getOption: <K extends keyof ClerkOptions>(key: K) => options[key],
    buildUrlWithAuth: (to: string) => {
      const url = new URL(to, window.location.origin);
      if (url.origin !== window.location.origin) {
        url.searchParams.set(DEV_BROWSER_TOKEN, 'dvb_1');
      }
      return url.href;
    },
  };
}

const absolute = (path: string) => `${window.location.origin}${path}`;

describe('where a finished sign-in lands', () => {
  it.each([
    { name: 'the root with nothing set', query: '', props: {}, landing: '/' },
    {
      name: 'fallbackRedirectUrl',
      query: '',
      props: { fallbackRedirectUrl: '/after-fallback' },
      landing: '/after-fallback',
    },
    {
      name: 'redirect_url over fallbackRedirectUrl',
      query: 'redirect_url=%2Ffrom-redirect-url',
      props: { fallbackRedirectUrl: '/after-fallback' },
      landing: '/from-redirect-url',
    },
    {
      name: 'forceRedirectUrl over redirect_url',
      query: 'redirect_url=%2Ffrom-redirect-url',
      props: { forceRedirectUrl: '/after-force' },
      landing: '/after-force',
    },
    {
      name: 'sign_in_force_redirect_url over forceRedirectUrl',
      query: 'sign_in_force_redirect_url=%2Ffrom-force-query',
      props: { forceRedirectUrl: '/after-force' },
      landing: '/from-force-query',
    },
    {
      name: 'sign_in_force_redirect_url over redirect_url',
      query: 'sign_in_force_redirect_url=%2Ffrom-force-query&redirect_url=%2Ffrom-redirect-url',
      props: {},
      landing: '/from-force-query',
    },
  ])('lands on $name', ({ query, props, landing }) => {
    const redirects = signInRedirects(clerkWith(), props, VIRTUAL, new URLSearchParams(query), DISPLAY_CONFIG);

    expect(redirects.afterSignIn).toBe(absolute(landing));
  });
});

describe('the sign-up and waitlist links', () => {
  it('link with no redirect parameter when the page has no redirect_url', () => {
    const redirects = signInRedirects(
      clerkWith({ signUpUrl: '/sign-up', waitlistUrl: '/waitlist' }),
      {},
      VIRTUAL,
      new URLSearchParams(),
      DISPLAY_CONFIG,
    );

    expect(redirects.signUp).toBe(absolute('/sign-up'));
    expect(redirects.waitlist).toBe(absolute('/waitlist'));
  });

  it('carry a relative redirect_url as an absolute URL in the hash', () => {
    const redirects = signInRedirects(
      clerkWith({ signUpUrl: '/sign-up', waitlistUrl: '/waitlist' }),
      {},
      VIRTUAL,
      new URLSearchParams('redirect_url=%2Ffrom-redirect-url'),
      DISPLAY_CONFIG,
    );
    const hash = `#/?redirect_url=${encodeURIComponent(absolute('/from-redirect-url'))}`;

    expect(redirects.signUp).toBe(absolute(`/sign-up${hash}`));
    expect(redirects.waitlist).toBe(absolute(`/waitlist${hash}`));
  });

  it('go to the instance waitlist with the dev browser token when the app sets no waitlistUrl', () => {
    const redirects = signInRedirects(
      clerkWith(),
      {},
      VIRTUAL,
      new URLSearchParams('redirect_url=%2Ffrom-redirect-url'),
      DISPLAY_CONFIG,
    );
    const url = new URL(redirects.waitlist);

    expect(`${url.origin}${url.pathname}`).toBe(DISPLAY_CONFIG.waitlistUrl);
    expect(url.searchParams.get(DEV_BROWSER_TOKEN)).toBe('dvb_1');
    expect(url.hash).toBe(`#/?redirect_url=${encodeURIComponent(absolute('/from-redirect-url'))}`);
  });

  it('take the signUpUrl and waitlistUrl props over the options', () => {
    const redirects = signInRedirects(
      clerkWith({ signUpUrl: '/sign-up', waitlistUrl: '/waitlist' }),
      { signUpUrl: '/register', waitlistUrl: '/early-access' },
      VIRTUAL,
      new URLSearchParams(),
      DISPLAY_CONFIG,
    );

    expect(redirects.signUp).toBe(absolute('/register'));
    expect(redirects.waitlist).toBe(absolute('/early-access'));
  });
});

describe('where a sign-up a provider started lands and goes on', () => {
  it.each([
    { name: 'the root with nothing set', query: '', props: {}, landing: '/' },
    {
      name: 'signUpFallbackRedirectUrl',
      query: '',
      props: { signUpFallbackRedirectUrl: '/welcome' },
      landing: '/welcome',
    },
    {
      name: 'signUpForceRedirectUrl over redirect_url',
      query: 'redirect_url=%2Ffrom-redirect-url',
      props: { signUpForceRedirectUrl: '/onboarding' },
      landing: '/onboarding',
    },
    {
      name: 'redirect_url over signUpFallbackRedirectUrl',
      query: 'redirect_url=%2Ffrom-redirect-url',
      props: { signUpFallbackRedirectUrl: '/welcome' },
      landing: '/from-redirect-url',
    },
  ])('lands on $name', ({ query, props, landing }) => {
    const redirects = signInRedirects(clerkWith(), props, VIRTUAL, new URLSearchParams(query), DISPLAY_CONFIG);

    expect(redirects.afterSignUp).toBe(absolute(landing));
  });

  it("builds the hand-off URLs on the app's sign-up URL, and the two verify URLs on the instance's, as ui does", () => {
    const redirects = signInRedirects(
      clerkWith({ signUpUrl: '/sign-up' }),
      {},
      VIRTUAL,
      new URLSearchParams('redirect_url=%2Ffrom-redirect-url'),
      DISPLAY_CONFIG,
    );
    const preserved = `?redirect_url=${encodeURIComponent(absolute('/from-redirect-url'))}`;

    expect(redirects.signUpHandOff).toEqual({
      continueSignUpUrl: absolute(`/sign-up#/continue${preserved}`),
      verifyEmailAddressUrl: `${DISPLAY_CONFIG.signUpUrl}#/verify-email-address`,
      verifyPhoneNumberUrl: `${DISPLAY_CONFIG.signUpUrl}#/verify-phone-number`,
      signUpProtectCheckUrl: absolute(`/sign-up#/protect-check${preserved}`),
      enterpriseConnectionsUrl: absolute(`/sign-up#/enterprise-connections${preserved}`),
    });
  });

  it('brings the redirect URLs back with a provider return', () => {
    const redirects = signInRedirects(
      clerkWith(),
      { fallbackRedirectUrl: '/home' },
      VIRTUAL,
      new URLSearchParams('redirect_url=%2Ffrom-redirect-url'),
      DISPLAY_CONFIG,
    );

    expect(Object.fromEntries(redirects.returnParams)).toEqual({
      redirect_url: absolute('/from-redirect-url'),
      sign_in_fallback_redirect_url: absolute('/home'),
    });
  });
});
