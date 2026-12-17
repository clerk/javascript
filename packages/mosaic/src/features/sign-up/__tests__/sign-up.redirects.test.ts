import type { ClerkOptions, SessionTask } from '@clerk/shared/types';
import { describe, expect, it } from 'vitest';

import { signUpRedirects } from '../sign-up.redirects';

const DISPLAY_CONFIG = {
  signInUrl: 'https://accounts.acme.test/sign-in',
  signUpUrl: 'https://accounts.acme.test/sign-up',
  waitlistUrl: 'https://accounts.acme.test/waitlist',
};
const SETUP_MFA: SessionTask = { key: 'setup-mfa' };
const DEV_BROWSER_TOKEN = '__clerk_db_jwt';

function productionClerk() {
  const options: ClerkOptions = {};
  return {
    __internal_getOption: <K extends keyof ClerkOptions>(key: K) => options[key],
    buildUrlWithAuth: (to: string) => to,
  };
}

function developmentClerk() {
  return {
    ...productionClerk(),
    buildUrlWithAuth: (to: string) => {
      const url = new URL(to, window.location.origin);
      if (url.origin !== window.location.origin) {
        url.searchParams.set(DEV_BROWSER_TOKEN, 'dvb_1');
      }
      return url.href;
    },
  };
}

function carriedDestination(taskUrl: string): string | null {
  const [, query = ''] = new URL(taskUrl).hash.split('?');
  return new URLSearchParams(query).get('sign_in_force_redirect_url');
}

describe('the URL of a task sign-in hosts', () => {
  it("carries the sign-up's destination without the dev browser token the destination itself gets", () => {
    const redirects = signUpRedirects(
      developmentClerk(),
      { forceRedirectUrl: 'https://app.acme.test/welcome' },
      new URLSearchParams(),
      DISPLAY_CONFIG,
    );

    expect(new URL(redirects.afterSignUp).searchParams.get(DEV_BROWSER_TOKEN)).toBe('dvb_1');
    expect(carriedDestination(redirects.task(SETUP_MFA, 'afterSignUp'))).toBe('https://app.acme.test/welcome');
  });

  it("carries the default destination on this page's origin, so a sign-in page on another origin lands back here", () => {
    const redirects = signUpRedirects(productionClerk(), {}, new URLSearchParams(), DISPLAY_CONFIG);

    expect(carriedDestination(redirects.task(SETUP_MFA, 'afterSignUp'))).toBe(`${window.location.origin}/`);
    expect(carriedDestination(redirects.task(SETUP_MFA, 'afterSignIn'))).toBe(`${window.location.origin}/`);
  });
});
