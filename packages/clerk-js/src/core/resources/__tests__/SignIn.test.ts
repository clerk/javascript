import { stringifyQueryParams } from '@clerk/shared/internal/clerk-js/querystring';
import { camelToSnake } from '@clerk/shared/underscore';
import { createDeferredPromise } from '@clerk/shared/utils';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { Clerk } from '../../clerk';
import { eventBus } from '../../events';
import { createFapiClient } from '../../fapiClient';
import { ProtectCheckGate } from '../../protectCheckGate';
import { signInErrorSignal, signInResourceSignal } from '../../signals';
import { BaseResource, Client, Environment } from '../internal';
import { SignIn } from '../SignIn';

const resourceFetch = BaseResource._fetch;

// Mock the authenticateWithPopup module
vi.mock('../../../utils/authenticateWithPopup', async () => {
  const actual = await vi.importActual('../../../utils/authenticateWithPopup');
  return {
    ...actual,
    _futureAuthenticateWithPopup: vi.fn(),
  };
});

// Import the mocked function after mocking
import { _futureAuthenticateWithPopup } from '../../../utils/authenticateWithPopup';

// Mock the CaptchaChallenge module
vi.mock('../../../utils/captcha/CaptchaChallenge', () => ({
  CaptchaChallenge: vi.fn().mockImplementation(function () {
    return {
      managedOrInvisible: vi.fn().mockResolvedValue({
        captchaToken: 'mock_captcha_token',
        captchaWidgetType: 'invisible',
      }),
    };
  }),
}));

const toFormFields = (body: Record<string, unknown>) =>
  Object.fromEntries(new URLSearchParams(stringifyQueryParams(body, { keyEncoder: camelToSnake })));

describe('SignIn', () => {
  beforeEach(() => {
    vi.stubGlobal('Intl', undefined);
  });

  it('can be serialized with JSON.stringify', () => {
    const signIn = new SignIn();
    const snapshot = JSON.stringify(signIn);
    expect(snapshot).toBeDefined();
  });

  it('keeps a null timezone across JSON, resource, and snapshot representations', () => {
    const signIn = new SignIn({ timezone: null } as any);

    expect(signIn.timezone).toBeNull();
    expect(signIn.__internal_toSnapshot().timezone).toBeNull();
  });

  it('defaults a missing timezone from an older snapshot to null', () => {
    const signIn = new SignIn({ id: 'signin_123' } as any);

    expect(signIn.timezone).toBeNull();
    expect(signIn.__internal_toSnapshot().timezone).toBeNull();
  });

  describe('prepareSecondFactor', () => {
    afterEach(() => {
      vi.clearAllMocks();
    });

    it('coalesces concurrent identical preparations', async () => {
      const deferred = createDeferredPromise<any>();
      const mockFetch = vi.fn().mockReturnValue(deferred.promise);
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);
      const params = { strategy: 'email_code' as const, emailAddressId: 'email_123' };

      const first = signIn.prepareSecondFactor(params);
      const second = signIn.prepareSecondFactor(params);

      expect(mockFetch).toHaveBeenCalledTimes(1);

      deferred.resolve({
        client: null,
        response: { id: 'signin_123' },
      });
      await Promise.all([first, second]);
    });

    it('does not coalesce preparations for different factors', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signin_123' },
      });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);

      await Promise.all([
        signIn.prepareSecondFactor({ strategy: 'email_code', emailAddressId: 'email_123' }),
        signIn.prepareSecondFactor({ strategy: 'email_code', emailAddressId: 'email_456' }),
      ]);

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('starts a new preparation after the previous request succeeds', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signin_123' },
      });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);
      const params = { strategy: 'email_code' as const, emailAddressId: 'email_123' };

      await signIn.prepareSecondFactor(params);
      await signIn.prepareSecondFactor(params);

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('starts a new preparation after the previous request fails', async () => {
      const mockFetch = vi
        .fn()
        .mockRejectedValueOnce(new Error('prepare failed'))
        .mockResolvedValueOnce({
          client: null,
          response: { id: 'signin_123' },
        });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);
      const params = { strategy: 'email_code' as const, emailAddressId: 'email_123' };

      await expect(signIn.prepareSecondFactor(params)).rejects.toThrow('prepare failed');
      await signIn.prepareSecondFactor(params);

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });

  describe('factor preparation across APIs', () => {
    afterEach(() => {
      vi.clearAllMocks();
    });

    it('coalesces concurrent first-factor preparations', async () => {
      const deferred = createDeferredPromise<any>();
      const mockFetch = vi.fn().mockReturnValue(deferred.promise);
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);
      const params = { strategy: 'email_code' as const, emailAddressId: 'email_123' };

      const first = signIn.prepareFirstFactor(params);
      const second = signIn.prepareFirstFactor(params);

      expect(mockFetch).toHaveBeenCalledTimes(1);

      deferred.resolve({
        client: null,
        response: { id: 'signin_123' },
      });
      await Promise.all([first, second]);
    });

    it('coalesces concurrent first-factor preparations from the future API', async () => {
      const deferred = createDeferredPromise<any>();
      const mockFetch = vi.fn().mockReturnValue(deferred.promise);
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);
      signIn.supportedFirstFactors = [
        { strategy: 'email_code', emailAddressId: 'email_123', safeIdentifier: 't***@example.com' },
      ];

      const first = signIn.__internal_future.emailCode.sendCode({ emailAddressId: 'email_123' });
      const second = signIn.__internal_future.emailCode.sendCode({ emailAddressId: 'email_123' });

      expect(mockFetch).toHaveBeenCalledTimes(1);

      deferred.resolve({
        client: null,
        response: { id: 'signin_123' },
      });
      await Promise.all([first, second]);
    });

    it('coalesces concurrent second-factor preparations from the future API', async () => {
      const deferred = createDeferredPromise<any>();
      const mockFetch = vi.fn().mockReturnValue(deferred.promise);
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);
      signIn.supportedSecondFactors = [
        { strategy: 'email_code', emailAddressId: 'email_123', safeIdentifier: 't***@example.com' },
      ];

      const first = signIn.__internal_future.mfa.sendEmailCode();
      const second = signIn.__internal_future.mfa.sendEmailCode();

      expect(mockFetch).toHaveBeenCalledTimes(1);

      deferred.resolve({
        client: null,
        response: { id: 'signin_123' },
      });
      await Promise.all([first, second]);
    });

    it('allows a new preparation after the TTL without aborting the pending request', async () => {
      vi.useFakeTimers();
      try {
        const firstDeferred = createDeferredPromise<any>();
        const secondDeferred = createDeferredPromise<any>();
        const mockFetch = vi
          .fn()
          .mockReturnValueOnce(firstDeferred.promise)
          .mockReturnValueOnce(secondDeferred.promise);
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({ id: 'signin_123' } as any);
        const params = { strategy: 'email_code' as const, emailAddressId: 'email_123' };

        const first = signIn.prepareFirstFactor(params);
        const duplicate = signIn.prepareFirstFactor(params);
        expect(mockFetch).toHaveBeenCalledTimes(1);

        vi.advanceTimersByTime(30_000);

        const replacement = signIn.prepareFirstFactor(params);
        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(mockFetch.mock.calls[0][0].signal.aborted).toBe(false);
        expect(mockFetch.mock.calls[1][0].signal.aborted).toBe(false);

        firstDeferred.resolve({
          client: null,
          response: { id: 'signin_123' },
        });
        await Promise.all([first, duplicate]);

        const replacementDuplicate = signIn.prepareFirstFactor(params);
        expect(mockFetch).toHaveBeenCalledTimes(2);

        secondDeferred.resolve({
          client: null,
          response: { id: 'signin_123' },
        });
        await Promise.all([replacement, replacementDuplicate]);
      } finally {
        vi.useRealTimers();
      }
    });

    it('does not coalesce preparations across different sign-in attempts', async () => {
      const deferred = createDeferredPromise<any>();
      const mockFetch = vi.fn().mockReturnValue(deferred.promise);
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);
      const params = { strategy: 'email_code' as const, emailAddressId: 'email_123' };

      const first = signIn.prepareFirstFactor(params);
      signIn.id = 'signin_456';
      const second = signIn.prepareFirstFactor(params);

      expect(mockFetch).toHaveBeenCalledTimes(2);

      deferred.resolve({
        client: null,
        response: { id: 'signin_456' },
      });
      await Promise.all([first, second]);
    });

    it('does not coalesce concurrent factor attempts', async () => {
      const deferred = createDeferredPromise<any>();
      const mockFetch = vi.fn().mockReturnValue(deferred.promise);
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);
      const params = { strategy: 'email_code' as const, code: '123456' };

      const first = signIn.attemptFirstFactor(params);
      const second = signIn.attemptFirstFactor(params);

      expect(mockFetch).toHaveBeenCalledTimes(2);

      deferred.resolve({
        client: null,
        response: { id: 'signin_123' },
      });
      await Promise.all([first, second]);
    });
  });

  describe('authenticateWithRedirect with an OAuth transport', () => {
    afterEach(() => {
      vi.clearAllMocks();
      SignIn.clerk = {} as any;
    });

    it('routes through the transport instead of windowNavigate when one is registered', async () => {
      const open = vi.fn().mockResolvedValue({ callbackUrl: 'myapp://sso-callback' });
      const handleResourceCallback = vi.fn().mockResolvedValue(undefined);
      SignIn.clerk = {
        buildUrlWithAuth: vi.fn(u => u),
        __internal_oauthTransport: { getRedirectUrl: () => 'myapp://sso-callback', open },
        __internal_handleResourceCallback: handleResourceCallback,
        __internal_environment: { displayConfig: { captchaOauthBypass: [] } },
      } as any;

      const mockFetch = vi.fn().mockResolvedValueOnce({
        client: null,
        response: {
          id: 'signin_123',
          first_factor_verification: {
            status: 'unverified',
            external_verification_redirect_url: 'https://provider.example/auth',
          },
        },
      });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn();
      await signIn.authenticateWithRedirect({
        strategy: 'oauth_google',
        redirectUrl: '/sso-callback',
        redirectUrlComplete: '/',
        __internal_callbackParams: { signInUrl: '/sign-in' },
      } as any);

      expect(open).toHaveBeenCalledWith(new URL('https://provider.example/auth'));
      expect(handleResourceCallback).toHaveBeenCalledWith(signIn, { signInUrl: '/sign-in' });
    });
  });

  describe('authenticateWithRedirect with oidcPrompt', () => {
    const originalFetch = BaseResource._fetch;

    afterEach(() => {
      BaseResource._fetch = originalFetch;
      vi.clearAllMocks();
      SignIn.clerk = {} as any;
    });

    it('sends oidc_prompt in the request that creates an OAuth sign-in', async () => {
      SignIn.clerk = {
        buildUrlWithAuth: vi.fn(u => u),
        __internal_windowNavigate: vi.fn(),
        __internal_environment: { displayConfig: { captchaOauthBypass: [] } },
      } as any;
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: {
          id: 'signin_123',
          first_factor_verification: {
            status: 'unverified',
            external_verification_redirect_url: 'https://accounts.google.example/auth',
          },
        },
      });
      BaseResource._fetch = mockFetch;

      await new SignIn().authenticateWithRedirect({
        strategy: 'oauth_google',
        redirectUrl: '/sso-callback',
        redirectUrlComplete: '/',
        oidcPrompt: 'select_account',
      });

      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch.mock.calls[0][0]).toMatchObject({ method: 'POST', path: '/client/sign_ins' });
      expect(toFormFields(mockFetch.mock.calls[0][0].body)).toMatchObject({
        strategy: 'oauth_google',
        oidc_prompt: 'select_account',
      });
    });
  });

  describe('authenticateWithRedirect with a pending challenge', () => {
    const originalFetch = BaseResource._fetch;

    afterEach(() => {
      BaseResource._fetch = originalFetch;
      vi.clearAllMocks();
      SignIn.clerk = {} as any;
    });

    const gatedResponse = {
      client: null,
      response: {
        id: 'signin_123',
        status: 'needs_protect_check',
        first_factor_verification: null,
        protect_check: {
          status: 'pending',
          token: 'challenge-token-abc',
          sdk_url: 'https://sdk.example.com/challenge.js',
        },
      },
    };

    const setupClerk = () => {
      const windowNavigate = vi.fn();
      SignIn.clerk = {
        buildUrlWithAuth: vi.fn(u => u),
        __internal_windowNavigate: windowNavigate,
        __internal_environment: { displayConfig: { captchaOauthBypass: [] } },
      } as any;
      return windowNavigate;
    };

    // The server builds the hand-off before it decides, so a challenged create can also carry a
    // usable redirect.
    const gatedWithHandOff = (url: string) => ({
      client: null,
      response: {
        ...gatedResponse.response,
        first_factor_verification: { status: 'unverified', external_verification_redirect_url: url },
      },
    });

    it('follows the hand-off a challenged OAuth create built, leaving the challenge for the way back', async () => {
      const windowNavigate = setupClerk();
      const mockFetch = vi.fn().mockResolvedValue(gatedWithHandOff('https://accounts.google.example/auth'));
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn();
      await signIn.authenticateWithRedirect({
        strategy: 'oauth_google',
        redirectUrl: '/sso-callback',
        redirectUrlComplete: '/',
      });

      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(windowNavigate).toHaveBeenCalledWith(new URL('https://accounts.google.example/auth'));
    });

    it('follows the create hand-off when the enterprise SSO prepare after it hits the same pending challenge', async () => {
      const windowNavigate = setupClerk();
      // Create builds the hand-off and is challenged; the prepare that follows lands on the same
      // pending gate and builds nothing new.
      const mockFetch = vi.fn().mockResolvedValue(gatedWithHandOff('https://idp.example/from-create'));
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn();
      await signIn.authenticateWithRedirect({
        strategy: 'enterprise_sso',
        redirectUrl: '/sso-callback',
        redirectUrlComplete: '/',
      });

      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(windowNavigate).toHaveBeenCalledWith(new URL('https://idp.example/from-create'));
    });

    it('does not follow a hand-off left from an earlier attempt when the prepare is challenged', async () => {
      const windowNavigate = setupClerk();
      // The challenged prepare builds no verification, so the redirect on the sign-in is stale and
      // may be for a different connection.
      BaseResource._fetch = vi.fn().mockResolvedValue(gatedWithHandOff('https://idp.example/earlier-attempt'));

      const signIn = new SignIn({ id: 'signin_123' } as any);
      await expect(
        signIn.authenticateWithRedirect({
          strategy: 'enterprise_sso',
          redirectUrl: '/sso-callback',
          redirectUrlComplete: '/',
          continueSignIn: true,
          enterpriseConnectionId: 'ent_other',
        }),
      ).rejects.toMatchObject({ code: 'protect_check_required' });

      expect(windowNavigate).not.toHaveBeenCalled();
    });

    it('throws protect_check_required when a challenged create built no hand-off', async () => {
      const windowNavigate = setupClerk();
      const mockFetch = vi.fn().mockResolvedValue(gatedResponse);
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn();
      await expect(
        signIn.authenticateWithRedirect({
          strategy: 'enterprise_sso',
          redirectUrl: '/sso-callback',
          redirectUrlComplete: '/',
        }),
      ).rejects.toMatchObject({ code: 'protect_check_required' });

      // Only the create call — the prepare is not attempted while the challenge is pending.
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(windowNavigate).not.toHaveBeenCalled();
      expect(signIn.protectCheck?.status).toBe('pending');
    });

    it('throws protect_check_required when preparing the enterprise SSO hand-off returns a challenge', async () => {
      const windowNavigate = setupClerk();
      const mockFetch = vi.fn().mockResolvedValue(gatedResponse);
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);
      await expect(
        signIn.authenticateWithRedirect({
          strategy: 'enterprise_sso',
          redirectUrl: '/sso-callback',
          redirectUrlComplete: '/',
          continueSignIn: true,
        }),
      ).rejects.toMatchObject({ code: 'protect_check_required' });

      expect(windowNavigate).not.toHaveBeenCalled();
      expect(signIn.protectCheck?.status).toBe('pending');
    });

    it('surfaces protect_check_required through an OAuth transport instead of opening it', async () => {
      // The transport expects a URL back. Returning without one used to surface as
      // `oauth_transport_missing_verification_url`, which hid the real reason.
      setupClerk();
      const transport = { getRedirectUrl: vi.fn().mockResolvedValue('app://callback'), open: vi.fn() };
      (SignIn.clerk as any).__internal_oauthTransport = transport;
      BaseResource._fetch = vi.fn().mockResolvedValue(gatedResponse);

      const signIn = new SignIn({ id: 'signin_123' } as any);
      await expect(
        signIn.authenticateWithRedirect({
          strategy: 'enterprise_sso',
          redirectUrl: '/sso-callback',
          redirectUrlComplete: '/',
          continueSignIn: true,
        }),
      ).rejects.toMatchObject({ code: 'protect_check_required' });

      expect(transport.open).not.toHaveBeenCalled();
    });

    it('follows the hand-off once no challenge is pending', async () => {
      const windowNavigate = setupClerk();
      BaseResource._fetch = vi.fn().mockResolvedValue({
        client: null,
        response: {
          id: 'signin_123',
          status: 'needs_first_factor',
          first_factor_verification: {
            status: 'unverified',
            external_verification_redirect_url: 'https://idp.example/auth',
          },
        },
      });

      const signIn = new SignIn({ id: 'signin_123' } as any);
      await signIn.authenticateWithRedirect({
        strategy: 'enterprise_sso',
        redirectUrl: '/sso-callback',
        redirectUrlComplete: '/',
        continueSignIn: true,
      });

      expect(windowNavigate).toHaveBeenCalledWith(new URL('https://idp.example/auth'));
    });
  });

  describe('signIn.create', () => {
    afterEach(() => {
      vi.clearAllMocks();
      vi.unstubAllGlobals();
    });

    it('includes locale in request body when navigator.language is available', async () => {
      vi.stubGlobal('navigator', { language: 'fr-FR' });

      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signin_123', status: 'needs_first_factor' },
      });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn();
      SignIn.clerk = {
        client: {
          captchaBypass: false,
        },
        __internal_environment: {
          displayConfig: {
            captchaOauthBypass: [],
          },
        },
      } as any;

      await signIn.create({ identifier: 'user@example.com' });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: 'user@example.com',
            locale: 'fr-FR',
          },
        }),
      );
    });

    it('excludes locale from request body when navigator.language is empty', async () => {
      vi.stubGlobal('navigator', { language: '' });

      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signin_123', status: 'needs_first_factor' },
      });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn();
      SignIn.clerk = {
        client: {
          captchaBypass: false,
        },
        __internal_environment: {
          displayConfig: {
            captchaOauthBypass: [],
          },
        },
      } as any;

      await signIn.create({ identifier: 'user@example.com' });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: 'user@example.com',
          },
        }),
      );
    });

    it('includes the detected timezone when creating a sign-in', async () => {
      vi.stubGlobal('Intl', {
        DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'America/New_York' }) }),
      });
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signin_123', status: 'needs_first_factor' },
      });
      BaseResource._fetch = mockFetch;
      const signIn = new SignIn();
      SignIn.clerk = {
        client: { captchaBypass: false },
        __internal_environment: { displayConfig: { captchaOauthBypass: [] } },
      } as any;

      await signIn.create({ identifier: 'user@example.com' });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ timezone: 'America/New_York' }),
        }),
      );
    });

    it('omits timezone when browser detection is unavailable', async () => {
      vi.stubGlobal('Intl', undefined);
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signin_123', status: 'needs_first_factor' },
      });
      BaseResource._fetch = mockFetch;
      const signIn = new SignIn();
      SignIn.clerk = {
        client: { captchaBypass: false },
        __internal_environment: { displayConfig: { captchaOauthBypass: [] } },
      } as any;

      await signIn.create({ identifier: 'user@example.com' });

      expect(mockFetch.mock.calls[0][0].body).not.toHaveProperty('timezone');
    });

    it('preserves an explicitly supplied timezone when creating a sign-in', async () => {
      vi.stubGlobal('Intl', {
        DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'America/New_York' }) }),
      });
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signin_123', status: 'needs_first_factor' },
      });
      BaseResource._fetch = mockFetch;
      const signIn = new SignIn();
      SignIn.clerk = {
        client: { captchaBypass: false },
        __internal_environment: { displayConfig: { captchaOauthBypass: [] } },
      } as any;

      await signIn.create({ identifier: 'user@example.com', timezone: 'Europe/Paris' });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.objectContaining({ body: expect.objectContaining({ timezone: 'Europe/Paris' }) }),
      );
    });

    it('does not inject timezone when continuing an existing sign-in', async () => {
      vi.stubGlobal('Intl', {
        DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'America/New_York' }) }),
      });
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signin_123', status: 'needs_first_factor' },
      });
      BaseResource._fetch = mockFetch;
      const signIn = new SignIn({ id: 'signin_123' } as any);

      await signIn.prepareFirstFactor({ strategy: 'email_code', emailAddressId: 'email_123' });

      expect(mockFetch.mock.calls[0][0].body).not.toHaveProperty('timezone');
    });

    it('includes captcha params when signUpIfMissing is true', async () => {
      vi.stubGlobal('__BUILD_DISABLE_RHC__', false);

      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signin_123', status: 'needs_first_factor' },
      });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn();
      SignIn.clerk = {
        client: {
          captchaBypass: false,
        },
        isStandardBrowser: true,
        __internal_environment: {
          displayConfig: {
            captchaOauthBypass: [],
            captchaPublicKey: 'test-site-key',
            captchaPublicKeyInvisible: 'test-invisible-key',
            captchaProvider: 'turnstile',
            captchaWidgetType: 'invisible',
          },
          userSettings: {
            signUp: {
              captcha_enabled: true,
            },
          },
        },
      } as any;

      await signIn.create({ identifier: 'user@example.com', signUpIfMissing: true });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: '/client/sign_ins',
          body: expect.objectContaining({
            identifier: 'user@example.com',
            signUpIfMissing: true,
            captchaToken: 'mock_captcha_token',
            captchaWidgetType: 'invisible',
          }),
        }),
      );
    });

    it('excludes captcha params when signUpIfMissing is false', async () => {
      vi.stubGlobal('__BUILD_DISABLE_RHC__', false);

      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signin_123', status: 'needs_first_factor' },
      });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn();
      SignIn.clerk = {
        client: {
          captchaBypass: false,
        },
        isStandardBrowser: true,
        __internal_environment: {
          displayConfig: {
            captchaOauthBypass: [],
            captchaPublicKey: 'test-site-key',
            captchaPublicKeyInvisible: 'test-invisible-key',
            captchaProvider: 'turnstile',
            captchaWidgetType: 'invisible',
          },
          userSettings: {
            signUp: {
              captcha_enabled: true,
            },
          },
        },
      } as any;

      await signIn.create({ identifier: 'user@example.com', signUpIfMissing: false });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: '/client/sign_ins',
          body: expect.not.objectContaining({
            captchaToken: expect.anything(),
            captchaWidgetType: expect.anything(),
          }),
        }),
      );
    });
  });

  describe('authenticateWithPasskey', () => {
    const mockPublicKeyCredential = {
      id: 'credential_123',
      rawId: new ArrayBuffer(32),
      response: {
        authenticatorData: new ArrayBuffer(37),
        clientDataJSON: new ArrayBuffer(121),
        signature: new ArrayBuffer(64),
        userHandle: null,
      },
      type: 'public-key',
    };

    const originalFetch = BaseResource._fetch;
    const originalClerk = SignIn.clerk;

    afterEach(() => {
      vi.clearAllMocks();
      vi.unstubAllGlobals();
      BaseResource._fetch = originalFetch;
      SignIn.clerk = originalClerk;
    });

    it('prepares and attempts the second factor when the sign-in needs a second factor', async () => {
      const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
      const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
        publicKeyCredential: mockPublicKeyCredential,
        error: null,
      });

      SignIn.clerk = {
        __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
        __internal_getPublicCredentials: mockWebAuthnGetCredential,
      } as any;

      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({
          client: null,
          response: {
            id: 'signin_123',
            status: 'needs_second_factor',
            supported_second_factors: [{ strategy: 'passkey' }],
            second_factor_verification: {
              nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }),
            },
          },
        })
        .mockResolvedValueOnce({
          client: null,
          response: { id: 'signin_123', status: 'complete' },
        });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({
        id: 'signin_123',
        status: 'needs_second_factor',
        supported_second_factors: [{ strategy: 'passkey' }, { strategy: 'totp' }],
      } as any);
      await signIn.authenticateWithPasskey();

      expect(mockFetch).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_second_factor',
          body: expect.objectContaining({ strategy: 'passkey' }),
        }),
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          method: 'POST',
          path: '/client/sign_ins/signin_123/attempt_second_factor',
          body: expect.objectContaining({
            strategy: 'passkey',
            publicKeyCredential: expect.any(String),
          }),
        }),
      );
    });

    it.each(['autofill', 'discoverable'] as const)(
      'creates a new sign-in for the %s flow even when the sign-in needs a passkey second factor',
      async flow => {
        const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
        const mockIsWebAuthnAutofillSupported = vi.fn().mockResolvedValue(true);
        const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
          publicKeyCredential: mockPublicKeyCredential,
          error: null,
        });

        SignIn.clerk = {
          __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
          __internal_isWebAuthnAutofillSupported: mockIsWebAuthnAutofillSupported,
          __internal_getPublicCredentials: mockWebAuthnGetCredential,
        } as any;

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_456',
              status: 'needs_first_factor',
              first_factor_verification: {
                nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }),
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_456', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({
          id: 'signin_123',
          status: 'needs_second_factor',
          supported_second_factors: [{ strategy: 'passkey' }],
        } as any);
        await signIn.authenticateWithPasskey({ flow });

        expect(mockFetch).toHaveBeenNthCalledWith(
          1,
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ins',
            body: expect.objectContaining({ strategy: 'passkey' }),
          }),
        );
        expect(mockFetch).toHaveBeenNthCalledWith(
          2,
          expect.objectContaining({
            path: '/client/sign_ins/signin_456/attempt_first_factor',
          }),
        );
        expect(mockWebAuthnGetCredential).toHaveBeenCalledWith(
          expect.objectContaining({ conditionalUI: flow === 'autofill' }),
        );
      },
    );

    it('falls through to the first-factor flow when the sign-in needs a second factor but does not offer passkey', async () => {
      const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
      const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
        publicKeyCredential: mockPublicKeyCredential,
        error: null,
      });

      SignIn.clerk = {
        __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
        __internal_getPublicCredentials: mockWebAuthnGetCredential,
      } as any;

      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({
          client: null,
          response: {
            id: 'signin_456',
            status: 'needs_first_factor',
            first_factor_verification: {
              nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }),
            },
          },
        })
        .mockResolvedValueOnce({
          client: null,
          response: { id: 'signin_456', status: 'complete' },
        });
      BaseResource._fetch = mockFetch;

      // A stale in-progress sign-in parked at needs_second_factor: e.g. the
      // backend didn't advertise passkey (instance toggle off, no registered
      // passkey, or an older-client version gate) while the start page still
      // offers browser-side passkey discovery.
      const signIn = new SignIn({
        id: 'signin_123',
        status: 'needs_second_factor',
        supported_second_factors: [{ strategy: 'totp' }],
      } as any);
      await signIn.authenticateWithPasskey({ flow: 'discoverable' });

      // The in-progress sign-in is discarded: a fresh sign-in is created and
      // the passkey verifies its first factor, as on clients that predate
      // passkey second factors.
      expect(mockFetch).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          method: 'POST',
          path: '/client/sign_ins',
          body: expect.objectContaining({ strategy: 'passkey' }),
        }),
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          method: 'POST',
          path: '/client/sign_ins/signin_456/attempt_first_factor',
          body: expect.objectContaining({
            strategy: 'passkey',
            publicKeyCredential: expect.any(String),
          }),
        }),
      );
    });

    it('forwards preferImmediatelyAvailableCredentials to the credential request in the discoverable flow', async () => {
      const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
      const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
        publicKeyCredential: mockPublicKeyCredential,
        error: null,
      });

      SignIn.clerk = {
        __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
        __internal_getPublicCredentials: mockWebAuthnGetCredential,
      } as any;

      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({
          client: null,
          response: {
            id: 'signin_456',
            status: 'needs_first_factor',
            first_factor_verification: {
              nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }),
            },
          },
        })
        .mockResolvedValueOnce({
          client: null,
          response: { id: 'signin_456', status: 'complete' },
        });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);
      await signIn.authenticateWithPasskey({ flow: 'discoverable', preferImmediatelyAvailableCredentials: true });

      expect(mockWebAuthnGetCredential).toHaveBeenCalledWith(
        expect.objectContaining({ preferImmediatelyAvailableCredentials: true }),
      );
    });

    it('forwards preferImmediatelyAvailableCredentials to the credential request for a passkey second factor', async () => {
      const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
      const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
        publicKeyCredential: mockPublicKeyCredential,
        error: null,
      });

      SignIn.clerk = {
        __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
        __internal_getPublicCredentials: mockWebAuthnGetCredential,
      } as any;

      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({
          client: null,
          response: {
            id: 'signin_123',
            status: 'needs_second_factor',
            supported_second_factors: [{ strategy: 'passkey' }],
            second_factor_verification: {
              nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }),
            },
          },
        })
        .mockResolvedValueOnce({
          client: null,
          response: { id: 'signin_123', status: 'complete' },
        });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({
        id: 'signin_123',
        status: 'needs_second_factor',
        supported_second_factors: [{ strategy: 'passkey' }, { strategy: 'totp' }],
      } as any);
      await signIn.authenticateWithPasskey({ preferImmediatelyAvailableCredentials: true });

      expect(mockFetch).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          path: '/client/sign_ins/signin_123/prepare_second_factor',
        }),
      );
      expect(mockWebAuthnGetCredential).toHaveBeenCalledWith(
        expect.objectContaining({ preferImmediatelyAvailableCredentials: true }),
      );
    });
  });

  describe('trusted_device strategy', () => {
    afterEach(() => {
      vi.clearAllMocks();
      vi.unstubAllGlobals();
    });

    it('creates a sign-in with a trusted device id', async () => {
      vi.stubGlobal('navigator', { language: '' });
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: {
          id: 'signin_123',
          status: 'needs_first_factor',
          first_factor_verification: {
            object: 'verification_trusted_device',
            status: 'unverified',
            strategy: 'trusted_device',
            attempts: 0,
            trusted_device_challenge: {
              object: 'trusted_device_challenge',
              challenge: 'challenge_value',
              challenge_id: 'tdch_123',
              trusted_device_id: 'td_123',
              client_data: 'client_data_value',
              expires_at: 1_700_000_300,
              algorithm: 'ES256',
            },
          },
        },
      });
      BaseResource._fetch = mockFetch;
      SignIn.clerk = {
        client: { captchaBypass: false },
        __internal_environment: { displayConfig: { captchaOauthBypass: [] } },
      } as any;

      const signIn = new SignIn();
      await signIn.create({ strategy: 'trusted_device', trustedDeviceId: 'td_123' });

      const { path, method, body } = mockFetch.mock.calls[0][0];
      expect({ path, method }).toEqual({ path: '/client/sign_ins', method: 'POST' });
      expect(toFormFields(body)).toEqual({ strategy: 'trusted_device', trusted_device_id: 'td_123' });
      expect(signIn.firstFactorVerification.trustedDeviceChallenge).toEqual({
        challenge: 'challenge_value',
        challengeId: 'tdch_123',
        trustedDeviceId: 'td_123',
        clientData: 'client_data_value',
        expiresAt: new Date(1_700_000_300_000),
        algorithm: 'ES256',
      });
    });

    it('attempts the first factor with a signed challenge', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signin_123', status: 'complete' },
      });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({ id: 'signin_123' } as any);
      await signIn.attemptFirstFactor({
        strategy: 'trusted_device',
        trustedDeviceId: 'td_123',
        clientData: 'client_data_value',
        signature: 'signature_value',
        algorithm: 'ES256',
      });

      const { path, method, body } = mockFetch.mock.calls[0][0];
      expect({ path, method }).toEqual({ path: '/client/sign_ins/signin_123/attempt_first_factor', method: 'POST' });
      expect(toFormFields(body)).toEqual({
        strategy: 'trusted_device',
        trusted_device_id: 'td_123',
        client_data: 'client_data_value',
        signature: 'signature_value',
        algorithm: 'ES256',
      });
    });
  });

  describe('SignInFuture', () => {
    it('can be serialized with JSON.stringify', () => {
      const signIn = new SignIn();
      const snapshot = JSON.stringify(signIn.__internal_future);
      expect(snapshot).toBeDefined();
    });

    it('exposes the sign-in timezone', () => {
      const signIn = new SignIn({ timezone: 'America/New_York' } as any);

      expect(signIn.__internal_future.timezone).toBe('America/New_York');
    });

    describe('selectFirstFactor', () => {
      beforeAll(() => {
        const signInCreatedJSON = {
          id: 'test_id',

          supported_first_factors: [
            { strategy: 'email_code', emailAddressId: 'email_address_0', safe_identifier: 'test+abc@clerk.com' },
            { strategy: 'email_code', emailAddressId: 'email_address_1', safe_identifier: 'test@clerk.com' },
            { strategy: 'phone_code', phoneNumberId: 'phone_number_1', safe_identifier: '+301234567890' },
          ],
        };

        const firstFactorPreparedJSON = {};

        BaseResource._fetch = vi.fn().mockImplementation(({ method, path, body }) => {
          if (method === 'POST' && path === '/client/sign_ins') {
            return Promise.resolve({
              client: null,
              response: { ...signInCreatedJSON, identifier: body.identifier },
            });
          }

          if (method === 'POST' && path === '/client/sign_ins/test_id/prepare_first_factor') {
            return Promise.resolve({
              client: null,
              response: firstFactorPreparedJSON,
            });
          }

          throw new Error('Unexpected call to BaseResource._fetch');
        });
      });

      it('should select correct first factor by email address', async () => {
        const signIn = new SignIn();
        await signIn.__internal_future.emailCode.sendCode({ emailAddress: 'test@clerk.com' });
        expect(BaseResource._fetch).toHaveBeenLastCalledWith({
          method: 'POST',
          path: '/client/sign_ins/test_id/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            emailAddressId: 'email_address_1',
            strategy: 'email_code',
          },
        });
      });

      it('should select correct first factor by email address ID', async () => {
        const signIn = new SignIn();
        await signIn.__internal_future.create({ identifier: 'test@clerk.com' });
        await signIn.__internal_future.emailCode.sendCode({ emailAddressId: 'email_address_1' });
        expect(BaseResource._fetch).toHaveBeenLastCalledWith({
          method: 'POST',
          path: '/client/sign_ins/test_id/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            emailAddressId: 'email_address_1',
            strategy: 'email_code',
          },
        });
      });

      it('should select correct first factor matching identifier when nothing is provided', async () => {
        const signIn = new SignIn();
        await signIn.__internal_future.create({ identifier: 'test@clerk.com' });
        await signIn.__internal_future.emailCode.sendCode();
        expect(BaseResource._fetch).toHaveBeenLastCalledWith({
          method: 'POST',
          path: '/client/sign_ins/test_id/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            emailAddressId: 'email_address_1',
            strategy: 'email_code',
          },
        });
      });

      it('should select correct first factor when nothing is provided', async () => {
        const signIn = new SignIn();
        await signIn.__internal_future.create({ identifier: '+12255550000' });
        await signIn.__internal_future.emailCode.sendCode();
        expect(BaseResource._fetch).toHaveBeenLastCalledWith({
          method: 'POST',
          path: '/client/sign_ins/test_id/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            emailAddressId: 'email_address_0',
            strategy: 'email_code',
          },
        });
      });
    });

    describe('create', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('includes locale in request body when navigator.language is available', async () => {
        vi.stubGlobal('navigator', { language: 'es-ES' });

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.create({ identifier: 'user@example.com' });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: 'user@example.com',
            locale: 'es-ES',
          },
        });
      });

      it('excludes locale from request body when navigator.language is empty', async () => {
        vi.stubGlobal('navigator', { language: '' });

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.create({ identifier: 'user@example.com' });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: 'user@example.com',
          },
        });
      });

      it('includes the detected timezone when creating a sign-in', async () => {
        vi.stubGlobal('Intl', {
          DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'America/New_York' }) }),
        });
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });
        BaseResource._fetch = mockFetch;

        await new SignIn().__internal_future.create({ identifier: 'user@example.com' });

        expect(mockFetch.mock.calls[0][0].body).toHaveProperty('timezone', 'America/New_York');
      });

      it('returns error property on success', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        const result = await signIn.__internal_future.create({ identifier: 'user@example.com' });

        expect(result).toHaveProperty('error', null);
      });

      it('returns error property on failure', async () => {
        const mockError = new Error('Test error');
        const mockFetch = vi.fn().mockRejectedValue(mockError);
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        const result = await signIn.__internal_future.create({ identifier: 'user@example.com' });

        expect(result).toHaveProperty('error', mockError);
      });

      it('includes captcha params when signUpIfMissing is true', async () => {
        vi.stubGlobal('__BUILD_DISABLE_RHC__', false);

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        SignIn.clerk = {
          client: {
            captchaBypass: false,
          },
          isStandardBrowser: true,
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
              captchaPublicKey: 'test-site-key',
              captchaPublicKeyInvisible: 'test-invisible-key',
              captchaProvider: 'turnstile',
              captchaWidgetType: 'invisible',
            },
            userSettings: {
              signUp: {
                captcha_enabled: true,
              },
            },
          },
        } as any;

        await signIn.__internal_future.create({ identifier: 'user@example.com', signUpIfMissing: true });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: 'user@example.com',
            signUpIfMissing: true,
            captchaToken: 'mock_captcha_token',
            captchaWidgetType: 'invisible',
          },
        });
      });

      it('excludes captcha params when signUpIfMissing is false', async () => {
        vi.stubGlobal('__BUILD_DISABLE_RHC__', false);

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        SignIn.clerk = {
          client: {
            captchaBypass: false,
          },
          isStandardBrowser: true,
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
              captchaPublicKey: 'test-site-key',
              captchaPublicKeyInvisible: 'test-invisible-key',
              captchaProvider: 'turnstile',
              captchaWidgetType: 'invisible',
            },
            userSettings: {
              signUp: {
                captcha_enabled: true,
              },
            },
          },
        } as any;

        await signIn.__internal_future.create({ identifier: 'user@example.com', signUpIfMissing: false });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: 'user@example.com',
            signUpIfMissing: false,
          },
        });
      });

      it('excludes captcha params when signUpIfMissing is not provided', async () => {
        vi.stubGlobal('__BUILD_DISABLE_RHC__', false);

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        SignIn.clerk = {
          client: {
            captchaBypass: false,
          },
          isStandardBrowser: true,
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
              captchaPublicKey: 'test-site-key',
              captchaPublicKeyInvisible: 'test-invisible-key',
              captchaProvider: 'turnstile',
              captchaWidgetType: 'invisible',
            },
            userSettings: {
              signUp: {
                captcha_enabled: true,
              },
            },
          },
        } as any;

        await signIn.__internal_future.create({ identifier: 'user@example.com' });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: 'user@example.com',
          },
        });
      });
    });

    describe('clientTrustState', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it.each([
        { reported: 'new', status: 'needs_second_factor' },
        { reported: 'known', status: 'needs_first_factor' },
        { reported: 'pending', status: 'needs_first_factor' },
      ])('exposes $reported when FAPI reports it', async ({ reported, status }) => {
        BaseResource._fetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status, client_trust_state: reported },
        });

        const signIn = new SignIn();
        await signIn.__internal_future.password({ identifier: 'user@example.com', password: 'password123' });

        expect(signIn.__internal_future.clientTrustState).toBe(reported);
      });

      it('is undefined when FAPI does not report it', async () => {
        BaseResource._fetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });

        const signIn = new SignIn();
        await signIn.__internal_future.password({ identifier: 'user@example.com', password: 'password123' });

        expect(signIn.__internal_future.clientTrustState).toBeUndefined();
      });

      it('is new while the status is needs_client_trust and FAPI omits the field', async () => {
        BaseResource._fetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_client_trust' },
        });

        const signIn = new SignIn();
        await signIn.__internal_future.password({ identifier: 'user@example.com', password: 'password123' });

        expect(signIn.__internal_future.clientTrustState).toBe('new');
        expect(signIn.clientTrustState).toBeUndefined();
      });

      it('prefers the value FAPI reports over the needs_client_trust status', async () => {
        BaseResource._fetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_client_trust', client_trust_state: 'pending' },
        });

        const signIn = new SignIn();
        await signIn.__internal_future.password({ identifier: 'user@example.com', password: 'password123' });

        expect(signIn.__internal_future.clientTrustState).toBe('pending');
      });

      it('survives a snapshot round trip', () => {
        const signIn = new SignIn({
          id: 'signin_123',
          status: 'needs_second_factor',
          client_trust_state: 'new',
        } as any);

        const restored = new SignIn(signIn.__internal_toSnapshot());

        expect(restored.__internal_future.clientTrustState).toBe('new');
      });
    });

    describe('password', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('uses identifier parameter when provided', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.password({ identifier: 'user@example.com', password: 'password123' });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: 'user@example.com',
            password: 'password123',
          },
        });
      });

      it('uses emailAddress parameter when provided', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.password({ emailAddress: 'user@example.com', password: 'password123' });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: 'user@example.com',
            password: 'password123',
          },
        });
      });

      it('uses phoneNumber parameter when provided', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.password({ phoneNumber: '+15551234567', password: 'password123' });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: '+15551234567',
            password: 'password123',
          },
        });
      });

      it('includes locale in request body when navigator.language is available', async () => {
        vi.stubGlobal('navigator', { language: 'de-DE' });

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.password({ identifier: 'user@example.com', password: 'password123' });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: 'user@example.com',
            password: 'password123',
            locale: 'de-DE',
          },
        });
      });

      it('reuses the timezone captured by an existing sign-in', async () => {
        vi.stubGlobal('Intl', {
          DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'America/New_York' }) }),
        });
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor', identifier: 'user@example.com' },
        });
        BaseResource._fetch = mockFetch;
        const signIn = new SignIn({
          id: 'signin_123',
          identifier: 'user@example.com',
          timezone: 'Europe/Paris',
        } as any);

        await signIn.__internal_future.password({ password: 'password123' });

        expect(mockFetch.mock.calls[0][0].body).toHaveProperty('timezone', 'Europe/Paris');
      });

      it('falls back to the browser timezone when an existing sign-in has none', async () => {
        vi.stubGlobal('Intl', {
          DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'America/New_York' }) }),
        });
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor', identifier: 'user@example.com' },
        });
        BaseResource._fetch = mockFetch;
        const signIn = new SignIn({ id: 'signin_123', identifier: 'user@example.com' } as any);

        await signIn.__internal_future.password({ password: 'password123' });

        expect(mockFetch.mock.calls[0][0].body).toHaveProperty('timezone', 'America/New_York');
      });

      it('uses previous identifier when no identifier parameter is provided', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123', status: 'needs_first_factor', identifier: 'user@example.com' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.create({ identifier: 'user@example.com' });

        mockFetch.mockClear();
        await signIn.__internal_future.password({ password: 'password123' });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            identifier: 'user@example.com',
            password: 'password123',
          },
        });
      });

      it('throws error when multiple identifier types are provided', async () => {
        const signIn = new SignIn();

        await expect(
          signIn.__internal_future.password({
            identifier: 'user@example.com',
            emailAddress: 'other@example.com',
            password: 'password123',
          } as any),
        ).rejects.toThrow();
      });
    });

    describe('sendEmailCode', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('creates signIn with emailAddress when no existing signIn', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: 'user@example.com',
              supported_first_factors: [{ strategy: 'email_code', emailAddressId: 'email_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.emailCode.sendCode({ emailAddress: 'user@example.com' });

        expect(mockFetch).toHaveBeenNthCalledWith(1, {
          method: 'POST',
          path: '/client/sign_ins',
          body: { identifier: 'user@example.com' },
        });

        expect(mockFetch).toHaveBeenNthCalledWith(2, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            emailAddressId: 'email_123',
            strategy: 'email_code',
          },
        });
      });

      it('uses emailAddressId when provided with existing signIn', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: 'user@example.com',
              supported_first_factors: [
                { strategy: 'email_code', emailAddressId: 'email_123' },
                { strategy: 'email_code', emailAddressId: 'email_456' },
              ],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.create({ identifier: 'user@example.com' });
        await signIn.__internal_future.emailCode.sendCode({ emailAddressId: 'email_456' });

        expect(mockFetch).toHaveBeenLastCalledWith({
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            emailAddressId: 'email_456',
            strategy: 'email_code',
          },
        });
      });

      it('throws error when emailAddressId is provided without existing signIn', async () => {
        const signIn = new SignIn();

        await expect(signIn.__internal_future.emailCode.sendCode({ emailAddressId: 'email_123' })).rejects.toThrow();
      });

      it('throws error when no emailAddress and no existing signIn', async () => {
        const signIn = new SignIn();

        await expect(signIn.__internal_future.emailCode.sendCode()).rejects.toThrow();
      });

      it('throws error when email code factor not found', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: {
            id: 'signin_123',
            identifier: 'user@example.com',
            supported_first_factors: [{ strategy: 'password' }],
          },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        const result = await signIn.__internal_future.emailCode.sendCode({ emailAddress: 'user@example.com' });

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('factor_not_found');
      });
    });

    describe('sendEmailLink', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('creates signIn with emailAddress when no existing signIn', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: 'user@example.com',
              supported_first_factors: [{ strategy: 'email_link', emailAddressId: 'email_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.emailLink.sendLink({
          emailAddress: 'user@example.com',
          verificationUrl: '/verify',
        });

        expect(mockFetch).toHaveBeenNthCalledWith(2, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            emailAddressId: 'email_123',
            redirectUrl: 'https://example.com/verify',
            strategy: 'email_link',
          },
        });
      });

      it('handles absolute verificationUrl', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: 'user@example.com',
              supported_first_factors: [{ strategy: 'email_link', emailAddressId: 'email_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.emailLink.sendLink({
          emailAddress: 'user@example.com',
          verificationUrl: 'https://other.com/verify',
        });

        expect(mockFetch).toHaveBeenNthCalledWith(2, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            emailAddressId: 'email_123',
            redirectUrl: 'https://other.com/verify',
            strategy: 'email_link',
          },
        });
      });

      it('uses emailAddressId when provided with existing signIn', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: 'user@example.com',
              supported_first_factors: [
                { strategy: 'email_link', emailAddressId: 'email_123' },
                { strategy: 'email_link', emailAddressId: 'email_456' },
              ],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.create({ identifier: 'user@example.com' });
        await signIn.__internal_future.emailLink.sendLink({ emailAddressId: 'email_456', verificationUrl: '/verify' });

        expect(mockFetch).toHaveBeenLastCalledWith({
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            emailAddressId: 'email_456',
            redirectUrl: 'https://example.com/verify',
            strategy: 'email_link',
          },
        });
      });

      it('throws error when emailAddressId is provided without existing signIn', async () => {
        const signIn = new SignIn();

        await expect(
          signIn.__internal_future.emailLink.sendLink({ emailAddressId: 'email_123', verificationUrl: '/verify' }),
        ).rejects.toThrow();
      });

      it('throws error when no emailAddress and no existing signIn', async () => {
        const signIn = new SignIn();

        await expect(signIn.__internal_future.emailLink.sendLink({ verificationUrl: '/verify' })).rejects.toThrow();
      });

      it('returns error when email link factor not found', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: {
            id: 'signin_123',
            identifier: 'user@example.com',
            supported_first_factors: [{ strategy: 'password' }],
          },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        const result = await signIn.__internal_future.emailLink.sendLink({
          emailAddress: 'user@example.com',
          verificationUrl: '/verify',
        });

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('factor_not_found');
      });
    });

    describe('waitForEmailLinkVerification', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      it('polls until firstFactorVerification status is verified', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { status: 'unverified' },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { status: 'verified' },
            },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({ id: 'signin_123' } as any);
        await signIn.__internal_future.emailLink.waitForVerification();

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'GET',
            path: '/client/sign_ins/signin_123',
          }),
          expect.anything(),
        );
      });

      it('polls until firstFactorVerification status is expired', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { status: 'unverified' },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { status: 'expired' },
            },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({ id: 'signin_123' } as any);
        await signIn.__internal_future.emailLink.waitForVerification();

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'GET',
            path: '/client/sign_ins/signin_123',
          }),
          expect.anything(),
        );
      });

      it('polls until firstFactorVerification status is transferable', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { status: 'unverified' },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { status: 'transferable' },
            },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({ id: 'signin_123' } as any);
        await signIn.__internal_future.emailLink.waitForVerification();

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'GET',
            path: '/client/sign_ins/signin_123',
          }),
          expect.anything(),
        );
      });
    });

    describe('sendPhoneCode', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      it('creates signIn with phoneNumber when no existing signIn', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: '+15551234567',
              supported_first_factors: [{ strategy: 'phone_code', phoneNumberId: 'phone_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.phoneCode.sendCode({ phoneNumber: '+15551234567' });

        expect(mockFetch).toHaveBeenNthCalledWith(1, {
          method: 'POST',
          path: '/client/sign_ins',
          body: { identifier: '+15551234567' },
        });

        expect(mockFetch).toHaveBeenNthCalledWith(2, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            phoneNumberId: 'phone_123',
            strategy: 'phone_code',
            channel: 'sms',
          },
        });
      });

      it('uses whatsapp channel when specified', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: '+15551234567',
              supported_first_factors: [{ strategy: 'phone_code', phoneNumberId: 'phone_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.phoneCode.sendCode({ phoneNumber: '+15551234567', channel: 'whatsapp' });

        expect(mockFetch).toHaveBeenNthCalledWith(2, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            phoneNumberId: 'phone_123',
            strategy: 'phone_code',
            channel: 'whatsapp',
          },
        });
      });

      it('uses phoneNumberId when provided with existing signIn', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: '+15551234567',
              supported_first_factors: [
                { strategy: 'phone_code', phoneNumberId: 'phone_123' },
                { strategy: 'phone_code', phoneNumberId: 'phone_456' },
              ],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.create({ identifier: '+15551234567' });
        await signIn.__internal_future.phoneCode.sendCode({ phoneNumberId: 'phone_456' });

        expect(mockFetch).toHaveBeenLastCalledWith({
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            phoneNumberId: 'phone_456',
            strategy: 'phone_code',
            channel: 'sms',
          },
        });
      });

      it('throws error when phoneNumberId is provided without existing signIn', async () => {
        const signIn = new SignIn();

        await expect(signIn.__internal_future.phoneCode.sendCode({ phoneNumberId: 'phone_123' })).rejects.toThrow();
      });

      it('throws error when no phoneNumber and no existing signIn', async () => {
        const signIn = new SignIn();

        await expect(signIn.__internal_future.phoneCode.sendCode()).rejects.toThrow();
      });

      it('returns error when phone code factor not found', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: {
            id: 'signin_123',
            identifier: '+15551234567',
            supported_first_factors: [{ strategy: 'password' }],
          },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        const result = await signIn.__internal_future.phoneCode.sendCode({ phoneNumber: '+15551234567' });

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('factor_not_found');
      });
    });

    describe('sendResetPasswordEmailCode', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      it('prepares first factor with reset password email code', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({
          id: 'signin_123',
          supported_first_factors: [
            {
              strategy: 'reset_password_email_code',
              email_address_id: 'email_123',
              safe_identifier: 'test@example.com',
            },
          ],
        } as any);
        await signIn.__internal_future.resetPasswordEmailCode.sendCode();

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            emailAddressId: 'email_123',
            strategy: 'reset_password_email_code',
          },
        });
      });

      it('throws error when no signIn ID', async () => {
        const signIn = new SignIn();

        await expect(signIn.__internal_future.resetPasswordEmailCode.sendCode()).rejects.toThrow();
      });

      it('returns error when reset password email code factor not found', async () => {
        const signIn = new SignIn({
          id: 'signin_123',
          supported_first_factors: [{ strategy: 'password' }],
        } as any);
        const result = await signIn.__internal_future.resetPasswordEmailCode.sendCode();

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('factor_not_found');
      });
    });

    describe('sendResetPasswordPhoneCode', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      it('creates signIn with phoneNumber when no existing signIn', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: '+15551234567',
              supported_first_factors: [
                {
                  strategy: 'reset_password_phone_code',
                  phone_number_id: 'phone_123',
                  safe_identifier: '+15551234567',
                },
              ],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.resetPasswordPhoneCode.sendCode({ phoneNumber: '+15551234567' });

        expect(mockFetch).toHaveBeenNthCalledWith(1, {
          method: 'POST',
          path: '/client/sign_ins',
          body: { identifier: '+15551234567' },
        });

        expect(mockFetch).toHaveBeenNthCalledWith(2, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            phoneNumberId: 'phone_123',
            strategy: 'reset_password_phone_code',
          },
        });
      });

      it('prepares first factor with reset password phone code', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({
          id: 'signin_123',
          supported_first_factors: [
            {
              strategy: 'reset_password_phone_code',
              phone_number_id: 'phone_123',
              safe_identifier: '+15551234567',
            },
          ],
        } as any);
        await signIn.__internal_future.resetPasswordPhoneCode.sendCode();

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            phoneNumberId: 'phone_123',
            strategy: 'reset_password_phone_code',
          },
        });
      });

      it('throws error when no signIn ID and no phoneNumber', async () => {
        const signIn = new SignIn();

        await expect(signIn.__internal_future.resetPasswordPhoneCode.sendCode()).rejects.toThrow();
      });

      it('returns error when reset password phone code factor not found', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: {
            id: 'signin_123',
            identifier: '+15551234567',
            supported_first_factors: [{ strategy: 'password' }],
          },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        const result = await signIn.__internal_future.resetPasswordPhoneCode.sendCode({ phoneNumber: '+15551234567' });

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('factor_not_found');
      });
    });

    describe('verifyResetPasswordPhoneCode', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      it('attempts first factor with reset password phone code', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({ id: 'signin_123' } as any);
        await signIn.__internal_future.resetPasswordPhoneCode.verifyCode({ code: '123456' });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins/signin_123/attempt_first_factor',
          body: {
            code: '123456',
            strategy: 'reset_password_phone_code',
          },
        });
      });
    });

    describe('submitResetPassword', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      it('resets password with default signOutOfOtherSessions', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({ id: 'signin_123' } as any);
        await signIn.__internal_future.resetPasswordEmailCode.submitPassword({ password: 'newPassword123' });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins/signin_123/reset_password',
          body: {
            password: 'newPassword123',
            signOutOfOtherSessions: true,
          },
        });
      });

      it('resets password with signOutOfOtherSessions false', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({ id: 'signin_123' } as any);
        await signIn.__internal_future.resetPasswordEmailCode.submitPassword({
          password: 'newPassword123',
          signOutOfOtherSessions: false,
        });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins/signin_123/reset_password',
          body: {
            password: 'newPassword123',
            signOutOfOtherSessions: false,
          },
        });
      });
    });

    describe('sendMFAPhoneCode', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      it('prepares second factor with phone code', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({
          id: 'signin_123',
          supported_second_factors: [
            { strategy: 'phone_code', phone_number_id: 'phone_123', safe_identifier: '+15551234567' },
          ],
        } as any);
        await signIn.__internal_future.mfa.sendPhoneCode();

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_second_factor',
          signal: expect.any(AbortSignal),
          body: {
            phoneNumberId: 'phone_123',
            strategy: 'phone_code',
          },
        });
      });

      it('returns error when phone code factor not found', async () => {
        const signIn = new SignIn({
          id: 'signin_123',
          supported_second_factors: [{ strategy: 'totp' }],
        } as any);
        const result = await signIn.__internal_future.mfa.sendPhoneCode();

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('factor_not_found');
      });
    });

    describe('sendMFAEmailCode', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      it('prepares second factor with email code', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({
          id: 'signin_123',
          supported_second_factors: [
            { strategy: 'email_code', email_address_id: 'email_123', safe_identifier: 'user@example.com' },
          ],
        } as any);
        await signIn.__internal_future.mfa.sendEmailCode();

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_second_factor',
          signal: expect.any(AbortSignal),
          body: {
            emailAddressId: 'email_123',
            strategy: 'email_code',
          },
        });
      });

      it('returns error when email code factor not found', async () => {
        const signIn = new SignIn({
          id: 'signin_123',
          supported_second_factors: [{ strategy: 'totp' }],
        } as any);
        const result = await signIn.__internal_future.mfa.sendEmailCode();

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('factor_not_found');
      });
    });

    describe('passkey', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('prepares first factor for passkey in standard flow', async () => {
        const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
        const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
          publicKeyCredential: {
            id: 'credential_123',
            rawId: new ArrayBuffer(32),
            response: {
              authenticatorData: new ArrayBuffer(37),
              clientDataJSON: new ArrayBuffer(121),
              signature: new ArrayBuffer(64),
              userHandle: null,
            },
            type: 'public-key',
          },
          error: null,
        });

        SignIn.clerk = {
          __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
          __internal_getPublicCredentials: mockWebAuthnGetCredential,
        } as any;

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              supported_first_factors: [{ strategy: 'passkey' }],
              first_factor_verification: {
                nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }),
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({
          id: 'signin_123',
          supported_first_factors: [{ strategy: 'passkey' }],
        } as any);
        await signIn.__internal_future.passkey();

        expect(mockFetch).toHaveBeenNthCalledWith(
          1,
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ins/signin_123/prepare_first_factor',
            signal: expect.any(AbortSignal),
            body: { strategy: 'passkey' },
          }),
        );

        expect(mockWebAuthnGetCredential).toHaveBeenCalled();
      });

      it('creates signIn with passkey for autofill flow', async () => {
        const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
        const mockIsWebAuthnAutofillSupported = vi.fn().mockResolvedValue(true);
        const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
          publicKeyCredential: {
            id: 'credential_123',
            rawId: new ArrayBuffer(32),
            response: {
              authenticatorData: new ArrayBuffer(37),
              clientDataJSON: new ArrayBuffer(121),
              signature: new ArrayBuffer(64),
              userHandle: null,
            },
            type: 'public-key',
          },
          error: null,
        });

        SignIn.clerk = {
          __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
          __internal_isWebAuthnAutofillSupported: mockIsWebAuthnAutofillSupported,
          __internal_getPublicCredentials: mockWebAuthnGetCredential,
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: {
                nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }),
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.passkey({ flow: 'autofill' });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ins',
            body: { strategy: 'passkey' },
          }),
        );

        expect(mockIsWebAuthnAutofillSupported).toHaveBeenCalled();
        expect(mockWebAuthnGetCredential).toHaveBeenCalled();
      });

      it('creates signIn with passkey for discoverable flow', async () => {
        const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
        const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
          publicKeyCredential: {
            id: 'credential_123',
            rawId: new ArrayBuffer(32),
            response: {
              authenticatorData: new ArrayBuffer(37),
              clientDataJSON: new ArrayBuffer(121),
              signature: new ArrayBuffer(64),
              userHandle: null,
            },
            type: 'public-key',
          },
          error: null,
        });

        SignIn.clerk = {
          __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
          __internal_getPublicCredentials: mockWebAuthnGetCredential,
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: {
                nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }),
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.passkey({ flow: 'discoverable' });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ins',
            body: { strategy: 'passkey' },
          }),
        );

        expect(mockWebAuthnGetCredential).toHaveBeenCalled();
      });

      it('forwards preferImmediatelyAvailableCredentials to the credential request', async () => {
        const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
        const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
          publicKeyCredential: {
            id: 'credential_123',
            rawId: new ArrayBuffer(32),
            response: {
              authenticatorData: new ArrayBuffer(37),
              clientDataJSON: new ArrayBuffer(121),
              signature: new ArrayBuffer(64),
              userHandle: null,
            },
            type: 'public-key',
          },
          error: null,
        });

        SignIn.clerk = {
          __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
          __internal_getPublicCredentials: mockWebAuthnGetCredential,
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: {
                nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }),
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.passkey({ flow: 'discoverable', preferImmediatelyAvailableCredentials: true });

        expect(mockWebAuthnGetCredential).toHaveBeenCalledWith(
          expect.objectContaining({ preferImmediatelyAvailableCredentials: true }),
        );
      });

      it('throws error when WebAuthn is not supported', async () => {
        const mockIsWebAuthnSupported = vi.fn().mockReturnValue(false);

        SignIn.clerk = {
          __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
        } as any;

        const signIn = new SignIn({ id: 'signin_123' } as any);

        await expect(signIn.__internal_future.passkey()).rejects.toThrow('Passkeys are not supported');
      });

      it('throws error when passkey factor not found in standard flow', async () => {
        const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);

        SignIn.clerk = {
          __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
        } as any;

        const signIn = new SignIn({
          id: 'signin_123',
          supported_first_factors: [{ strategy: 'password' }],
        } as any);

        const result = await signIn.__internal_future.passkey();

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('factor_not_found');
      });

      it('throws error when public key credential is null', async () => {
        const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
        const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
          publicKeyCredential: null,
          error: new Error('User cancelled'),
        });

        SignIn.clerk = {
          __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
          __internal_getPublicCredentials: mockWebAuthnGetCredential,
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: {
            id: 'signin_123',
            first_factor_verification: {
              nonce: null,
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        const result = await signIn.__internal_future.passkey({ flow: 'autofill' });

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('missing_public_key_options');
      });

      it('attempts first factor with serialized public key credential', async () => {
        const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
        const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
          publicKeyCredential: {
            id: 'credential_123',
            rawId: new ArrayBuffer(32),
            response: {
              authenticatorData: new ArrayBuffer(37),
              clientDataJSON: new ArrayBuffer(121),
              signature: new ArrayBuffer(64),
              userHandle: null,
            },
            type: 'public-key',
          },
          error: null,
        });

        SignIn.clerk = {
          __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
          __internal_getPublicCredentials: mockWebAuthnGetCredential,
        } as any;

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              supported_first_factors: [{ strategy: 'passkey' }],
              first_factor_verification: {
                nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }),
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({
          id: 'signin_123',
          supported_first_factors: [{ strategy: 'passkey' }],
        } as any);
        await signIn.__internal_future.passkey();

        // Check that two calls were made
        expect(mockFetch).toHaveBeenCalledTimes(2);
        // Check that the second call includes passkey strategy
        expect(mockFetch).toHaveBeenNthCalledWith(
          2,
          expect.objectContaining({
            body: expect.objectContaining({
              strategy: 'passkey',
            }),
          }),
        );
      });
    });

    describe('mfa.passkey', () => {
      const originalFetch = BaseResource._fetch;
      const originalClerk = SignIn.clerk;

      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
        BaseResource._fetch = originalFetch;
        SignIn.clerk = originalClerk;
      });

      it('prepares and attempts the passkey second factor', async () => {
        const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);
        const mockWebAuthnGetCredential = vi.fn().mockResolvedValue({
          publicKeyCredential: {
            id: 'credential_123',
            rawId: new ArrayBuffer(32),
            response: {
              authenticatorData: new ArrayBuffer(37),
              clientDataJSON: new ArrayBuffer(121),
              signature: new ArrayBuffer(64),
              userHandle: null,
            },
            type: 'public-key',
          },
          error: null,
        });

        SignIn.clerk = {
          __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
          __internal_getPublicCredentials: mockWebAuthnGetCredential,
        } as any;

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              status: 'needs_second_factor',
              supported_second_factors: [{ strategy: 'passkey' }],
              second_factor_verification: {
                nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }),
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({
          id: 'signin_123',
          status: 'needs_second_factor',
          supported_second_factors: [{ strategy: 'passkey' }],
        } as any);
        await signIn.__internal_future.mfa.passkey();

        expect(mockFetch).toHaveBeenNthCalledWith(
          1,
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ins/signin_123/prepare_second_factor',
            body: { strategy: 'passkey' },
          }),
        );
        expect(mockFetch).toHaveBeenNthCalledWith(
          2,
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ins/signin_123/attempt_second_factor',
            body: expect.objectContaining({
              strategy: 'passkey',
              publicKeyCredential: expect.any(String),
            }),
          }),
        );
      });

      it('returns error when passkey second factor is not available', async () => {
        const mockIsWebAuthnSupported = vi.fn().mockReturnValue(true);

        SignIn.clerk = {
          __internal_isWebAuthnSupported: mockIsWebAuthnSupported,
        } as any;

        const signIn = new SignIn({
          id: 'signin_123',
          status: 'needs_second_factor',
          supported_second_factors: [{ strategy: 'totp' }],
        } as any);

        const result = await signIn.__internal_future.mfa.passkey();

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('factor_not_found');
      });
    });

    describe('web3', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('authenticates with metamask strategy', async () => {
        SignIn.clerk = {
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: '0x1234567890123456789012345678901234567890',
              supported_first_factors: [{ strategy: 'web3_metamask_signature', web3WalletId: 'wallet_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { message: 'nonce_123' },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getMetamaskIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithMetamask: vi.fn().mockResolvedValue('signature_123'),
        } as any);

        const signIn = new SignIn();
        await signIn.__internal_future.web3({ strategy: 'web3_metamask_signature' });

        expect(mockFetch).toHaveBeenNthCalledWith(1, {
          method: 'POST',
          path: '/client/sign_ins',
          body: { identifier: '0x1234567890123456789012345678901234567890' },
        });

        expect(mockFetch).toHaveBeenNthCalledWith(2, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            web3WalletId: 'wallet_123',
            strategy: 'web3_metamask_signature',
          },
        });

        expect(mockFetch).toHaveBeenNthCalledWith(3, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/attempt_first_factor',
          body: {
            signature: 'signature_123',
            strategy: 'web3_metamask_signature',
          },
        });
      });

      it('authenticates with coinbase_wallet strategy', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: '0x1234567890123456789012345678901234567890',
              supported_first_factors: [{ strategy: 'web3_coinbase_wallet_signature', web3WalletId: 'wallet_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { message: 'nonce_123' },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getCoinbaseWalletIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithCoinbaseWallet: vi.fn().mockResolvedValue('signature_123'),
        } as any);

        const signIn = new SignIn();
        await signIn.__internal_future.web3({ strategy: 'web3_coinbase_wallet_signature' });

        expect(mockFetch).toHaveBeenNthCalledWith(3, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/attempt_first_factor',
          body: {
            signature: 'signature_123',
            strategy: 'web3_coinbase_wallet_signature',
          },
        });
      });

      it('retries coinbase_wallet signature on error code 4001', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: '0x1234567890123456789012345678901234567890',
              supported_first_factors: [{ strategy: 'web3_coinbase_wallet_signature', web3WalletId: 'wallet_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { message: 'nonce_123' },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        const mockGenerateSignature = vi
          .fn()
          .mockRejectedValueOnce({ code: 4001, message: 'User rejected' })
          .mockResolvedValueOnce('signature_123');

        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getCoinbaseWalletIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithCoinbaseWallet: mockGenerateSignature,
        } as any);

        const signIn = new SignIn();
        await signIn.__internal_future.web3({ strategy: 'web3_coinbase_wallet_signature' });

        expect(mockGenerateSignature).toHaveBeenCalledTimes(2);
        expect(mockFetch).toHaveBeenNthCalledWith(3, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/attempt_first_factor',
          body: {
            signature: 'signature_123',
            strategy: 'web3_coinbase_wallet_signature',
          },
        });
      });

      it('does not retry coinbase_wallet signature on non-4001 error', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: '0x1234567890123456789012345678901234567890',
              supported_first_factors: [{ strategy: 'web3_coinbase_wallet_signature', web3WalletId: 'wallet_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { message: 'nonce_123' },
            },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        const mockError = { code: 5000, message: 'Other error' };
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getCoinbaseWalletIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithCoinbaseWallet: vi.fn().mockRejectedValue(mockError),
        } as any);

        const signIn = new SignIn();
        const result = await signIn.__internal_future.web3({ strategy: 'web3_coinbase_wallet_signature' });

        expect(result.error).toEqual(mockError);
      });

      it('authenticates with base strategy', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: '0x1234567890123456789012345678901234567890',
              supported_first_factors: [{ strategy: 'web3_base_signature', web3WalletId: 'wallet_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { message: 'nonce_123' },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getBaseIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithBase: vi.fn().mockResolvedValue('signature_123'),
        } as any);

        const signIn = new SignIn();
        await signIn.__internal_future.web3({ strategy: 'web3_base_signature' });

        expect(mockFetch).toHaveBeenNthCalledWith(3, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/attempt_first_factor',
          body: {
            signature: 'signature_123',
            strategy: 'web3_base_signature',
          },
        });
      });

      it('authenticates with okx_wallet strategy', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: '0x1234567890123456789012345678901234567890',
              supported_first_factors: [{ strategy: 'web3_okx_wallet_signature', web3WalletId: 'wallet_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: { message: 'nonce_123' },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getOKXWalletIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithOKXWallet: vi.fn().mockResolvedValue('signature_123'),
        } as any);

        const signIn = new SignIn();
        await signIn.__internal_future.web3({ strategy: 'web3_okx_wallet_signature' });

        expect(mockFetch).toHaveBeenNthCalledWith(3, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/attempt_first_factor',
          body: {
            signature: 'signature_123',
            strategy: 'web3_okx_wallet_signature',
          },
        });
      });

      it('returns error when web3 first factor not found', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: {
            id: 'signin_123',
            identifier: '0x1234567890123456789012345678901234567890',
            supported_first_factors: [{ strategy: 'password' }],
          },
        });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getMetamaskIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
        } as any);

        const signIn = new SignIn();
        const result = await signIn.__internal_future.web3({ strategy: 'web3_metamask_signature' });

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('factor_not_found');
      });

      it('returns error when nonce not found', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              identifier: '0x1234567890123456789012345678901234567890',
              supported_first_factors: [{ strategy: 'web3_metamask_signature', web3WalletId: 'wallet_123' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: {},
            },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getMetamaskIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
        } as any);

        const signIn = new SignIn();
        const result = await signIn.__internal_future.web3({ strategy: 'web3_metamask_signature' });

        expect(result.error).toBeTruthy();
        expect(result.error?.code).toBe('web3_nonce_not_found');
      });
    });

    describe('sso', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('sends oidc_prompt in the request that creates an OAuth sign-in', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });
        SignIn.clerk = {
          buildUrlWithAuth: vi.fn().mockReturnValue('https://example.com/sso-callback'),
          __internal_windowNavigate: vi.fn(),
          __internal_environment: { displayConfig: { captchaOauthBypass: [] } },
        } as any;
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: {
            id: 'signin_123',
            first_factor_verification: {
              status: 'unverified',
              external_verification_redirect_url: 'https://accounts.google.example/auth',
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const { error } = await new SignIn().__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: '/dashboard',
          redirectCallbackUrl: '/sso-callback',
          oidcPrompt: 'select_account',
        });

        expect(error).toBeNull();
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(mockFetch.mock.calls[0][0]).toMatchObject({ method: 'POST', path: '/client/sign_ins' });
        expect(toFormFields(mockFetch.mock.calls[0][0].body)).toMatchObject({
          strategy: 'oauth_google',
          oidc_prompt: 'select_account',
        });
      });

      it('creates signIn with enterprise_sso strategy and prepares first factor', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockBuildUrlWithAuth = vi.fn().mockReturnValue('https://example.com/sso-callback');
        SignIn.clerk = {
          buildUrlWithAuth: mockBuildUrlWithAuth,
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signin_123' },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_123',
              first_factor_verification: {
                status: 'unverified',
                external_verification_redirect_url: 'https://sso.example.com/auth',
              },
            },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.sso({
          strategy: 'enterprise_sso',
          redirectUrl: 'https://complete.example.com',
          redirectCallbackUrl: '/sso-callback',
          oidcPrompt: 'login',
          enterpriseConnectionId: 'conn_123',
        });

        expect(mockFetch).toHaveBeenNthCalledWith(2, {
          method: 'POST',
          path: '/client/sign_ins/signin_123/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            strategy: 'enterprise_sso',
            redirectUrl: 'https://example.com/sso-callback',
            actionCompleteRedirectUrl: 'https://complete.example.com',
            oidcPrompt: 'login',
            enterpriseConnectionId: 'conn_123',
          },
        });
      });

      it('prepares browser OAuth handoff for non-popup sso redirects', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const prepareHandoff = vi
          .fn()
          .mockResolvedValue('https://example.com/complete?__clerk_key_oauth_state=state123');
        SignIn.clerk = {
          buildUrlWithAuth: vi.fn().mockReturnValue('https://example.com/sso-callback'),
          __internal_windowNavigate: vi.fn(),
          __internal_prepareBrowserOAuthHandoff: prepareHandoff,
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: {
            id: 'signin_123',
            first_factor_verification: {
              status: 'unverified',
              external_verification_redirect_url: 'https://sso.example.com/auth',
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: '/complete',
          redirectCallbackUrl: '/sso-callback',
        });

        expect(prepareHandoff).toHaveBeenCalledWith('https://example.com/complete');
        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            body: expect.objectContaining({
              actionCompleteRedirectUrl: 'https://example.com/complete?__clerk_key_oauth_state=state123',
            }),
          }),
        );
      });

      it.each(['saml', 'enterprise_sso'] as const)(
        'does not prepare browser OAuth handoff for %s sso redirects',
        async strategy => {
          vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

          const prepareHandoff = vi.fn();
          SignIn.clerk = {
            buildUrlWithAuth: vi.fn().mockReturnValue('https://example.com/sso-callback'),
            __internal_windowNavigate: vi.fn(),
            __internal_prepareBrowserOAuthHandoff: prepareHandoff,
            __internal_environment: {
              displayConfig: {
                captchaOauthBypass: [],
              },
            },
          } as any;

          const mockFetch = vi.fn().mockResolvedValue({
            client: null,
            response: {
              id: 'signin_saml_123',
              first_factor_verification: {
                status: 'unverified',
                external_verification_redirect_url: 'https://idp.example.com/saml',
              },
            },
          });
          BaseResource._fetch = mockFetch;

          const signIn = new SignIn();
          await signIn.__internal_future.sso({
            strategy,
            redirectUrl: '/complete',
            redirectCallbackUrl: '/sso-callback',
          });

          expect(prepareHandoff).not.toHaveBeenCalled();
          expect(mockFetch).toHaveBeenCalledWith(
            expect.objectContaining({
              body: expect.objectContaining({
                actionCompleteRedirectUrl: 'https://example.com/complete',
              }),
            }),
          );
        },
      );

      it('reuses an existing ticket sign-in when preparing enterprise SSO', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        SignIn.clerk = {
          buildUrlWithAuth: vi.fn().mockReturnValue('https://example.com/sso-callback'),
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_ticket',
              status: 'needs_first_factor',
              supported_first_factors: [{ strategy: 'enterprise_sso' }],
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_ticket',
              first_factor_verification: {
                status: 'unverified',
                external_verification_redirect_url: 'https://sso.example.com/auth',
              },
            },
          });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.ticket({ ticket: 'ticket_123' });
        await signIn.__internal_future.sso({
          strategy: 'enterprise_sso',
          redirectUrl: 'https://complete.example.com',
          redirectCallbackUrl: '/sso-callback',
        });

        expect(mockFetch).toHaveBeenNthCalledWith(2, {
          method: 'POST',
          path: '/client/sign_ins/signin_ticket/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: {
            strategy: 'enterprise_sso',
            redirectUrl: 'https://example.com/sso-callback',
            actionCompleteRedirectUrl: 'https://complete.example.com',
          },
        });
      });

      it('reuses an existing ticket sign-in when starting OAuth rather than creating a new one', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        SignIn.clerk = {
          buildUrlWithAuth: vi.fn().mockReturnValue('https://example.com/sso-callback'),
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi.fn().mockResolvedValueOnce({
          client: null,
          response: {
            id: 'signin_ticket',
            status: 'needs_first_factor',
            supported_first_factors: [{ strategy: 'oauth_google' }],
          },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.ticket({ ticket: 'ticket_123' });
        const result = await signIn.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: 'https://complete.example.com',
          redirectCallbackUrl: '/sso-callback',
        });

        // The ticket sign-in carries no conflicting OAuth verification, so the OAuth call
        // reuses it instead of POSTing a fresh `/client/sign_ins` (which would drop the ticket).
        expect(result.error).toBeNull();
        expect(mockFetch).toHaveBeenCalledTimes(1);
      });

      it('reuses an existing enterprise SSO sign-in and uses the fresh redirect URL when retrying after an abandoned attempt', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockPopup = { location: { href: '' } } as Window;

        SignIn.clerk = {
          buildUrlWithAuth: vi.fn().mockReturnValue('https://example.com/sso-callback'),
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_enterprise',
              first_factor_verification: {
                status: 'unverified',
                external_verification_redirect_url: 'https://sso.example.com/auth/fresh',
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signin_enterprise',
              status: 'complete',
            },
          });
        BaseResource._fetch = mockFetch;

        vi.mocked(_futureAuthenticateWithPopup).mockImplementation((_clerk, params) => {
          params.popup.location.href = params.externalVerificationRedirectURL.toString();
          return Promise.resolve();
        });

        const signIn = new SignIn({
          id: 'signin_enterprise',
          object: 'sign_in',
          status: 'needs_first_factor',
          first_factor_verification: {
            status: 'unverified',
            strategy: 'enterprise_sso',
            external_verification_redirect_url: 'https://sso.example.com/auth/stale',
          },
        } as any);

        const result = await signIn.__internal_future.sso({
          strategy: 'enterprise_sso',
          redirectUrl: 'https://complete.example.com',
          redirectCallbackUrl: '/sso-callback',
          popup: mockPopup,
        });

        expect(result.error).toBeNull();
        expect(mockFetch).toHaveBeenNthCalledWith(1, {
          method: 'POST',
          path: '/client/sign_ins/signin_enterprise/prepare_first_factor',
          signal: expect.any(AbortSignal),
          body: expect.objectContaining({
            strategy: 'enterprise_sso',
          }),
        });
        expect(mockFetch).not.toHaveBeenCalledWith(
          expect.objectContaining({ method: 'POST', path: '/client/sign_ins' }),
        );
        expect(mockPopup.location.href).toBe('https://sso.example.com/auth/fresh');
      });

      it('handles relative redirectUrl by converting to absolute', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockBuildUrlWithAuth = vi.fn().mockReturnValue('https://example.com/sso-callback');
        SignIn.clerk = {
          buildUrlWithAuth: mockBuildUrlWithAuth,
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: {
            id: 'signin_123',
            first_factor_verification: {
              status: 'unverified',
              external_verification_redirect_url: 'https://sso.example.com/auth',
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: '/complete',
          redirectCallbackUrl: '/sso-callback',
        });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ins',
          body: {
            strategy: 'oauth_google',
            redirectUrl: 'https://example.com/sso-callback',
            actionCompleteRedirectUrl: 'https://example.com/complete',
          },
        });
      });

      it('creates a new OAuth sign-in when retrying after a previous provider redirect was abandoned', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockPopup = { location: { href: '' } } as Window;
        const mockBuildUrlWithAuth = vi.fn().mockImplementation(url => {
          if (url.startsWith('/')) {
            return 'https://example.com' + url;
          }
          return url;
        });

        SignIn.clerk = {
          buildUrlWithAuth: mockBuildUrlWithAuth,
          buildUrl: vi.fn().mockImplementation(path => 'https://example.com' + path),
          frontendApi: 'clerk.example.com',
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi.fn();
        mockFetch.mockResolvedValueOnce({
          client: null,
          response: {
            id: 'signin_github',
            first_factor_verification: {
              status: 'unverified',
              external_verification_redirect_url: 'https://github.com/login/oauth/authorize',
            },
          },
        });
        mockFetch.mockResolvedValueOnce({
          client: null,
          response: {
            id: 'signin_github',
            status: 'complete',
          },
        });
        BaseResource._fetch = mockFetch;

        vi.mocked(_futureAuthenticateWithPopup).mockImplementation((_clerk, params) => {
          params.popup.location.href = params.externalVerificationRedirectURL.toString();
          return Promise.resolve();
        });

        const signIn = new SignIn({
          id: 'signin_google',
          object: 'sign_in',
          status: 'needs_first_factor',
          first_factor_verification: {
            status: 'unverified',
            strategy: 'oauth_google',
            external_verification_redirect_url: 'https://accounts.google.com/o/oauth2/auth',
          },
        } as any);

        const result = await signIn.__internal_future.sso({
          strategy: 'oauth_github',
          redirectUrl: 'https://complete.example.com',
          redirectCallbackUrl: '/sso-callback',
          popup: mockPopup,
        });

        expect(result.error).toBeNull();
        expect(mockFetch).toHaveBeenNthCalledWith(1, {
          method: 'POST',
          path: '/client/sign_ins',
          body: expect.objectContaining({
            strategy: 'oauth_github',
          }),
        });
        expect(mockPopup.location.href).toBe('https://github.com/login/oauth/authorize');
      });

      it('creates a fresh OAuth sign-in when retrying the same provider after an abandoned redirect (SDK-75)', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockPopup = { location: { href: '' } } as Window;
        const mockBuildUrlWithAuth = vi.fn().mockImplementation(url => {
          if (url.startsWith('/')) {
            return 'https://example.com' + url;
          }
          return url;
        });

        SignIn.clerk = {
          buildUrlWithAuth: mockBuildUrlWithAuth,
          buildUrl: vi.fn().mockImplementation(path => 'https://example.com' + path),
          frontendApi: 'clerk.example.com',
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi.fn();
        mockFetch.mockResolvedValueOnce({
          client: null,
          response: {
            id: 'signin_google_2',
            first_factor_verification: {
              status: 'unverified',
              external_verification_redirect_url: 'https://accounts.google.com/o/oauth2/auth?attempt=2',
            },
          },
        });
        mockFetch.mockResolvedValueOnce({
          client: null,
          response: {
            id: 'signin_google_2',
            status: 'complete',
          },
        });
        BaseResource._fetch = mockFetch;

        vi.mocked(_futureAuthenticateWithPopup).mockImplementation((_clerk, params) => {
          params.popup.location.href = params.externalVerificationRedirectURL.toString();
          return Promise.resolve();
        });

        // Existing sign-in left over from a first, abandoned Google attempt (stale redirect).
        const signIn = new SignIn({
          id: 'signin_google_1',
          object: 'sign_in',
          status: 'needs_first_factor',
          first_factor_verification: {
            status: 'unverified',
            strategy: 'oauth_google',
            external_verification_redirect_url: 'https://accounts.google.com/o/oauth2/auth?attempt=1',
          },
        } as any);

        const result = await signIn.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: 'https://complete.example.com',
          redirectCallbackUrl: '/sso-callback',
          popup: mockPopup,
        });

        // Same provider, but the stale redirect must not be replayed: a fresh sign-in is
        // POSTed and we navigate to the new redirect rather than the abandoned one.
        expect(result.error).toBeNull();
        expect(mockFetch).toHaveBeenNthCalledWith(1, {
          method: 'POST',
          path: '/client/sign_ins',
          body: expect.objectContaining({
            strategy: 'oauth_google',
          }),
        });
        expect(mockPopup.location.href).toBe('https://accounts.google.com/o/oauth2/auth?attempt=2');
      });

      it('uses popup when provided', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockPopup = { location: { href: '' } } as Window;
        const mockBuildUrlWithAuth = vi.fn().mockImplementation(url => {
          // Convert relative URLs to absolute
          if (url.startsWith('/')) {
            return 'https://example.com' + url;
          }
          return url;
        });

        SignIn.clerk = {
          buildUrlWithAuth: mockBuildUrlWithAuth,
          buildUrl: vi.fn().mockImplementation(path => 'https://example.com' + path),
          frontendApi: 'clerk.example.com',
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi.fn();
        // First call: create signIn - returns with first_factor_verification
        mockFetch.mockResolvedValueOnce({
          client: null,
          response: {
            id: 'signin_123',
            first_factor_verification: {
              status: 'unverified',
              external_verification_redirect_url: 'https://sso.example.com/auth',
            },
          },
        });
        // Second call: reload after popup
        mockFetch.mockResolvedValueOnce({
          client: null,
          response: {
            id: 'signin_123',
            status: 'complete',
          },
        });
        BaseResource._fetch = mockFetch;

        vi.mocked(_futureAuthenticateWithPopup).mockImplementation((_clerk, params) => {
          // Simulate the actual behavior of setting popup href
          params.popup.location.href = params.externalVerificationRedirectURL.toString();
          return Promise.resolve();
        });

        const signIn = new SignIn();
        const result = await signIn.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: 'https://complete.example.com',
          redirectCallbackUrl: '/sso-callback',
          popup: mockPopup,
        });

        expect(result.error).toBeNull();
        expect(_futureAuthenticateWithPopup).toHaveBeenCalledWith(
          SignIn.clerk,
          expect.objectContaining({
            popup: mockPopup,
            externalVerificationRedirectURL: expect.any(URL),
          }),
        );
        expect(mockPopup.location.href).toBe('https://sso.example.com/auth');

        // Verify that wrapWithPopupRoutes was used by checking the fetch body contains popup-callback URLs
        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            body: expect.objectContaining({
              redirectUrl: expect.stringContaining('/popup-callback'),
              actionCompleteRedirectUrl: expect.stringContaining('/popup-callback'),
            }),
          }),
        );
      });
    });

    describe('ticket', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('uses ticket from query param when not provided', async () => {
        const mockSearchParams = new URLSearchParams('?__clerk_ticket=ticket_from_query');
        vi.stubGlobal('window', {
          location: {
            search: '?__clerk_ticket=ticket_from_query',
            href: 'https://example.com?__clerk_ticket=ticket_from_query',
          },
        });
        vi.stubGlobal('URLSearchParams', vi.fn().mockReturnValue(mockSearchParams));

        SignIn.clerk = {
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.ticket();

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ins',
            body: { strategy: 'ticket', ticket: 'ticket_from_query' },
          }),
        );
      });

      it('uses provided ticket parameter', async () => {
        const mockSearchParams = new URLSearchParams('?__clerk_ticket=ticket_from_query');
        vi.stubGlobal('window', {
          location: {
            search: '?__clerk_ticket=ticket_from_query',
            href: 'https://example.com?__clerk_ticket=ticket_from_query',
          },
        });
        vi.stubGlobal('URLSearchParams', vi.fn().mockReturnValue(mockSearchParams));

        SignIn.clerk = {
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signin_123' },
        });
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn();
        await signIn.__internal_future.ticket({ ticket: 'provided_ticket' });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ins',
            body: { strategy: 'ticket', ticket: 'provided_ticket' },
          }),
        );
      });
    });

    describe('finalize', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      it('reloads client and sets active session', async () => {
        const mockReload = vi.fn().mockResolvedValue({});
        const mockSetActive = vi.fn().mockResolvedValue({});

        SignIn.clerk = {
          client: { reload: mockReload, sessions: [] },
          setActive: mockSetActive,
        } as any;

        const signIn = new SignIn({ id: 'signin_123', created_session_id: 'session_123' } as any);
        await signIn.__internal_future.finalize();

        expect(mockReload).toHaveBeenCalled();
        expect(mockSetActive).toHaveBeenCalledWith({ session: 'session_123', navigate: undefined });
      });

      it('passes navigate parameter to setActive', async () => {
        const mockReload = vi.fn().mockResolvedValue({});
        const mockSetActive = vi.fn().mockResolvedValue({});
        const mockNavigate = vi.fn();

        SignIn.clerk = {
          client: { reload: mockReload, sessions: [] },
          setActive: mockSetActive,
        } as any;

        const signIn = new SignIn({ id: 'signin_123', created_session_id: 'session_123' } as any);
        await signIn.__internal_future.finalize({ navigate: mockNavigate });

        expect(mockSetActive).toHaveBeenCalledWith({ session: 'session_123', navigate: mockNavigate });
      });

      it('throws error when no created session ID', async () => {
        const signIn = new SignIn({ id: 'signin_123' } as any);

        await expect(signIn.__internal_future.finalize()).rejects.toThrow();
      });
    });

    describe('reset', () => {
      let mockClient: { signIn: SignIn; resetSignIn: ReturnType<typeof vi.fn> };

      beforeEach(() => {
        // Set up mock client with resetSignIn method that simulates what the real
        // Client.resetSignIn does: creates a new SignIn, updates signals via events,
        // and the State class responds by updating the actual signal values
        mockClient = {
          signIn: new SignIn(null),
          resetSignIn: vi.fn().mockImplementation(function (this: typeof mockClient) {
            const newSignIn = new SignIn(null);
            this.signIn = newSignIn;
            // Emit events like the real implementation
            eventBus.emit('resource:error', { resource: newSignIn, error: null });
            // Also update signals directly since State isn't set up in tests
            signInResourceSignal({ resource: newSignIn });
            signInErrorSignal({ error: null });
          }),
        };
        SignIn.clerk = {
          client: mockClient,
        } as any;
      });

      afterEach(() => {
        vi.clearAllMocks();
        vi.restoreAllMocks();
        // Reset signals to initial state
        signInResourceSignal({ resource: null });
        signInErrorSignal({ error: null });
      });

      it('does NOT emit resource:fetch with status fetching', async () => {
        const emitSpy = vi.spyOn(eventBus, 'emit');
        const mockFetch = vi.fn();
        BaseResource._fetch = mockFetch;

        const signIn = new SignIn({ id: 'signin_123', status: 'needs_first_factor' } as any);
        await signIn.__internal_future.reset();

        // Verify that resource:fetch was NOT called with status: 'fetching'
        const fetchingCalls = emitSpy.mock.calls.filter(
          call => call[0] === 'resource:fetch' && call[1]?.status === 'fetching',
        );
        expect(fetchingCalls).toHaveLength(0);
        // Verify no API calls were made
        expect(mockFetch).not.toHaveBeenCalled();
      });

      it('clears any previous errors by updating signInErrorSignal', async () => {
        // Set an initial error
        signInErrorSignal({ error: new Error('Previous error') });
        expect(signInErrorSignal().error).toBeTruthy();

        const signIn = new SignIn({ id: 'signin_123', status: 'needs_first_factor' } as any);
        await signIn.__internal_future.reset();

        // Verify that error signal was cleared
        expect(signInErrorSignal().error).toBeNull();
      });

      it('returns error: null on success', async () => {
        const signIn = new SignIn({ id: 'signin_123', status: 'needs_first_factor' } as any);
        const result = await signIn.__internal_future.reset();

        expect(result).toHaveProperty('error', null);
      });

      it('resets an existing signin with data to a fresh null state', async () => {
        const signIn = new SignIn({
          id: 'signin_123',
          status: 'needs_first_factor',
          identifier: 'user@example.com',
        } as any);

        // Verify initial state
        expect(signIn.id).toBe('signin_123');
        expect(signIn.status).toBe('needs_first_factor');
        expect(signIn.identifier).toBe('user@example.com');

        await signIn.__internal_future.reset();

        // Verify that signInResourceSignal was updated with a new SignIn(null) instance
        const updatedSignIn = signInResourceSignal().resource;
        expect(updatedSignIn).toBeInstanceOf(SignIn);
        expect(updatedSignIn?.id).toBeUndefined();
        expect(updatedSignIn?.status).toBeNull();
        expect(updatedSignIn?.identifier).toBeNull();
      });

      it('updates clerk.client.signIn with the fresh null instance', async () => {
        const originalSignIn = new SignIn({
          id: 'signin_123',
          status: 'needs_first_factor',
          identifier: 'user@example.com',
        } as any);
        mockClient.signIn = originalSignIn;

        // Verify initial state
        expect(mockClient.signIn.id).toBe('signin_123');
        expect(mockClient.signIn.status).toBe('needs_first_factor');

        await originalSignIn.__internal_future.reset();

        // Verify that clerk.client.signIn was updated with a new SignIn(null) instance
        expect(mockClient.signIn).toBeInstanceOf(SignIn);
        expect(mockClient.signIn.id).toBeUndefined();
        expect(mockClient.signIn.status).toBeNull();
        expect(mockClient.signIn.identifier).toBeNull();
      });
    });
  });

  describe('protectCheck', () => {
    const originalFetch = BaseResource._fetch;

    afterEach(() => {
      // Restore the patched _fetch so the mock can't leak into any block added below.
      BaseResource._fetch = originalFetch;
      vi.clearAllMocks();
    });

    it('deserializes protect_check from JSON', () => {
      const signIn = new SignIn({
        id: 'signin_123',
        object: 'sign_in',
        status: 'needs_protect_check',
        supported_identifiers: [],
        identifier: 'user@example.com',
        user_data: {} as any,
        supported_first_factors: [],
        supported_second_factors: [],
        first_factor_verification: null,
        second_factor_verification: null,
        created_session_id: null,
        protect_check: {
          status: 'pending',
          token: 'challenge-token-abc',
          sdk_url: 'https://sdk.example.com/challenge.js',
          expires_at: 1741564800000,
          ui_hints: { theme: 'dark' },
        },
      });

      expect(signIn.status).toBe('needs_protect_check');
      expect(signIn.protectCheck?.status).toBe('pending');
      expect(signIn.protectCheck?.token).toBe('challenge-token-abc');
      expect(signIn.protectCheck?.sdkUrl).toBe('https://sdk.example.com/challenge.js');
      expect(signIn.protectCheck?.expiresAt).toBe(1741564800000);
      expect(signIn.protectCheck?.uiHints).toEqual({ theme: 'dark' });
    });

    it('sets protectCheck to null when not present in JSON', () => {
      const signIn = new SignIn({
        id: 'signin_123',
        object: 'sign_in',
        status: 'needs_first_factor',
        supported_identifiers: [],
        identifier: 'user@example.com',
        user_data: {} as any,
        supported_first_factors: [],
        supported_second_factors: [],
        first_factor_verification: null,
        second_factor_verification: null,
        created_session_id: null,
      } as any);

      expect(signIn.protectCheck).toBeNull();
    });

    it('handles protect_check with optional fields omitted', () => {
      const signIn = new SignIn({
        id: 'signin_123',
        object: 'sign_in',
        status: 'needs_protect_check',
        supported_identifiers: [],
        identifier: 'user@example.com',
        user_data: {} as any,
        supported_first_factors: [],
        supported_second_factors: [],
        first_factor_verification: null,
        second_factor_verification: null,
        created_session_id: null,
        protect_check: {
          status: 'pending',
          token: 'minimal-token',
          sdk_url: 'https://example.com/sdk.js',
        },
      });

      expect(signIn.protectCheck?.expiresAt).toBeUndefined();
      expect(signIn.protectCheck?.uiHints).toBeUndefined();

      const snapshot = signIn.__internal_toSnapshot();
      expect(snapshot.protect_check).toEqual({
        status: 'pending',
        token: 'minimal-token',
        sdk_url: 'https://example.com/sdk.js',
      });
    });

    it('round-trips protectCheck through snapshot', () => {
      const signIn = new SignIn({
        id: 'signin_123',
        object: 'sign_in',
        status: 'needs_protect_check',
        supported_identifiers: [],
        identifier: 'user@example.com',
        user_data: {} as any,
        supported_first_factors: [],
        supported_second_factors: [],
        first_factor_verification: null,
        second_factor_verification: null,
        created_session_id: null,
        protect_check: {
          status: 'pending',
          token: 'test-token',
          sdk_url: 'https://example.com/sdk.js',
          expires_at: 1700000000000,
          ui_hints: {},
        },
      });

      const snapshot = signIn.__internal_toSnapshot();
      expect(snapshot.protect_check).toEqual({
        status: 'pending',
        token: 'test-token',
        sdk_url: 'https://example.com/sdk.js',
        expires_at: 1700000000000,
        ui_hints: {},
      });

      const signIn2 = new SignIn(snapshot);
      expect(signIn2.protectCheck?.token).toBe('test-token');
    });

    it('calls _basePatch with correct params for submitProtectCheck', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: {
          id: 'signin_123',
          object: 'sign_in',
          status: 'needs_first_factor',
          supported_identifiers: [],
          identifier: 'user@example.com',
          user_data: {},
          supported_first_factors: [],
          supported_second_factors: [],
          first_factor_verification: null,
          second_factor_verification: null,
          created_session_id: null,
          protect_check: null,
        },
      });
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn({
        id: 'signin_123',
        object: 'sign_in',
        status: 'needs_protect_check',
        supported_identifiers: [],
        identifier: 'user@example.com',
        user_data: {} as any,
        supported_first_factors: [],
        supported_second_factors: [],
        first_factor_verification: null,
        second_factor_verification: null,
        created_session_id: null,
        protect_check: {
          status: 'pending',
          token: 'challenge-token',
          sdk_url: 'https://example.com/sdk.js',
        },
      });

      const result = await signIn.submitProtectCheck({ proofToken: 'proof-abc' });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: '/client/sign_ins/signin_123/protect_check',
          body: { proof_token: 'proof-abc' },
        }),
      );
      expect(result.status).toBe('needs_first_factor');
      expect(result.protectCheck).toBeNull();
    });
  });

  describe('ssoBypassFirstFactors', () => {
    const baseJSON = {
      id: 'signin_123',
      object: 'sign_in',
      status: 'needs_first_factor',
      supported_identifiers: [],
      identifier: 'user@corp.com',
      user_data: {} as any,
      supported_first_factors: [{ strategy: 'enterprise_sso' }],
      supported_second_factors: [],
      first_factor_verification: null,
      second_factor_verification: null,
      created_session_id: null,
    } as any;

    it('defaults to null when the field is absent', () => {
      const signIn = new SignIn(baseJSON);

      expect(signIn.ssoBypassFirstFactors).toBeNull();
      expect(signIn.__internal_future.ssoBypassFirstFactors).toEqual([]);
      expect(signIn.__internal_toSnapshot().sso_bypass_first_factors).toBeUndefined();
    });

    it('round-trips the field through the snapshot', () => {
      const signIn = new SignIn({
        ...baseJSON,
        sso_bypass_first_factors: [
          { strategy: 'email_code', safe_identifier: 'user@corp.com', email_address_id: 'idn_hmac' },
        ],
      });

      expect(signIn.ssoBypassFirstFactors).toEqual([
        { strategy: 'email_code', safeIdentifier: 'user@corp.com', emailAddressId: 'idn_hmac' },
      ]);
      expect(signIn.__internal_future.ssoBypassFirstFactors).toEqual(signIn.ssoBypassFirstFactors);

      const snapshot = signIn.__internal_toSnapshot();
      expect(snapshot.sso_bypass_first_factors).toEqual([
        { strategy: 'email_code', safe_identifier: 'user@corp.com', email_address_id: 'idn_hmac' },
      ]);
      expect(new SignIn(snapshot).ssoBypassFirstFactors).toEqual(signIn.ssoBypassFirstFactors);
    });
  });
});

describe('SignIn protect_check gate', () => {
  let previousClerk: any;

  beforeEach(() => {
    previousClerk = SignIn.clerk;
    SignIn.clerk = {} as any;
    vi.spyOn(ProtectCheckGate.prototype, 'resolve').mockResolvedValue(undefined);
    BaseResource._fetch = vi.fn().mockResolvedValue({
      client: null,
      response: {
        id: 'signin_123',
        status: 'needs_protect_check',
        protect_check: { status: 'pending', token: 'challenge-token', sdk_url: 'https://protect.example.com/sdk.js' },
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SignIn.clerk = previousClerk;
  });

  it('hands the resource to the gate after a Future call', async () => {
    const signIn = new SignIn();

    await signIn.__internal_future.create({ identifier: 'user@example.com' });

    expect(ProtectCheckGate.prototype.resolve).toHaveBeenCalledWith(SignIn.clerk, signIn, undefined);
  });

  it('returns a classic call with the gate still pending', async () => {
    const signIn = new SignIn();

    await signIn.create({ identifier: 'user@example.com' });

    expect(signIn.protectCheck?.token).toBe('challenge-token');
    expect(ProtectCheckGate.prototype.resolve).not.toHaveBeenCalled();
  });

  describe('Future sso', () => {
    let windowNavigate: ReturnType<typeof vi.fn>;

    const handOff = (url: string) => ({ status: 'unverified', external_verification_redirect_url: url });
    const challenged = (firstFactorVerification: ReturnType<typeof handOff> | null = null) => ({
      client: null,
      response: {
        id: 'signin_123',
        status: 'needs_protect_check',
        first_factor_verification: firstFactorVerification,
        protect_check: { status: 'pending', token: 'challenge-token', sdk_url: 'https://protect.example.com/sdk.js' },
      },
    });
    const cleared = (firstFactorVerification: ReturnType<typeof handOff>) => ({
      client: null,
      response: { id: 'signin_123', status: 'needs_first_factor', first_factor_verification: firstFactorVerification },
    });

    beforeEach(() => {
      vi.stubGlobal('window', { location: { origin: 'https://example.com', href: 'https://example.com/sign-in' } });
      windowNavigate = vi.fn();
      SignIn.clerk = {
        buildUrlWithAuth: vi.fn(url => url),
        buildUrl: vi.fn(path => 'https://example.com' + path),
        frontendApi: 'clerk.example.com',
        __internal_windowNavigate: windowNavigate,
        __internal_environment: { displayConfig: { captchaOauthBypass: [] } },
      } as any;
    });

    afterEach(() => {
      vi.clearAllMocks();
      vi.unstubAllGlobals();
    });

    it('goes to the provider when a challenged create carries a hand-off, leaving the challenge for the way back', async () => {
      BaseResource._fetch = vi.fn().mockResolvedValue(challenged(handOff('https://accounts.google.example/auth')));

      const signIn = new SignIn();
      const { error } = await signIn.__internal_future.sso({
        strategy: 'oauth_google',
        redirectUrl: 'https://example.com/protected',
        redirectCallbackUrl: 'https://example.com/sso-callback',
      });

      expect(error).toBeNull();
      expect(windowNavigate).toHaveBeenCalledWith(new URL('https://accounts.google.example/auth'));
      expect(ProtectCheckGate.prototype.resolve).not.toHaveBeenCalled();
    });

    it('runs the challenge before going to the provider when a challenged create has no hand-off', async () => {
      BaseResource._fetch = vi
        .fn()
        .mockResolvedValueOnce(challenged())
        .mockResolvedValueOnce(cleared(handOff('https://accounts.google.example/auth')));
      const resolve = vi.mocked(ProtectCheckGate.prototype.resolve).mockImplementation(async (_clerk, resource) => {
        await resource.submitProtectCheck({ proofToken: 'proof' });
      });

      const signIn = new SignIn();
      const { error } = await signIn.__internal_future.sso({
        strategy: 'oauth_google',
        redirectUrl: 'https://example.com/protected',
        redirectCallbackUrl: 'https://example.com/sso-callback',
      });

      expect(error).toBeNull();
      expect(resolve).toHaveBeenCalledTimes(1);
      expect(resolve.mock.calls[0][1]).toBe(signIn);
      expect(windowNavigate).toHaveBeenCalledWith(new URL('https://accounts.google.example/auth'));
      expect(resolve.mock.invocationCallOrder[0]).toBeLessThan(windowNavigate.mock.invocationCallOrder[0]);
    });

    it('follows the create hand-off when the enterprise SSO prepare after it hits the same pending challenge', async () => {
      const mockFetch = vi.fn().mockResolvedValue(challenged(handOff('https://idp.example/from-create')));
      BaseResource._fetch = mockFetch;

      const signIn = new SignIn();
      const { error } = await signIn.__internal_future.sso({
        strategy: 'enterprise_sso',
        redirectUrl: 'https://example.com/protected',
        redirectCallbackUrl: 'https://example.com/sso-callback',
      });

      expect(error).toBeNull();
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(windowNavigate).toHaveBeenCalledWith(new URL('https://idp.example/from-create'));
      expect(ProtectCheckGate.prototype.resolve).not.toHaveBeenCalled();
    });

    it('prepares enterprise SSO again after a challenged prepare instead of following an older redirect', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce(challenged())
        .mockResolvedValueOnce(cleared(handOff('https://idp.example/fresh')));
      BaseResource._fetch = mockFetch;
      const resolve = vi.mocked(ProtectCheckGate.prototype.resolve).mockImplementation(async (_clerk, resource) => {
        (resource as SignIn).protectCheck = null;
      });

      const signIn = new SignIn({
        id: 'signin_123',
        object: 'sign_in',
        status: 'needs_first_factor',
        first_factor_verification: handOff('https://idp.example/stale'),
      } as any);
      const { error } = await signIn.__internal_future.sso({
        strategy: 'enterprise_sso',
        redirectUrl: 'https://example.com/protected',
        redirectCallbackUrl: 'https://example.com/sso-callback',
      });

      expect(error).toBeNull();
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch.mock.calls.every(([init]) => init.path.endsWith('/prepare_first_factor'))).toBe(true);
      expect(resolve.mock.invocationCallOrder[0]).toBeLessThan(mockFetch.mock.invocationCallOrder[1]);
      expect(windowNavigate).toHaveBeenCalledWith(new URL('https://idp.example/fresh'));
      expect(windowNavigate).toHaveBeenCalledTimes(1);
    });

    it('runs a challenge that is waiting when the popup returns', async () => {
      const popup = { location: { href: '' } } as Window;
      BaseResource._fetch = vi
        .fn()
        .mockResolvedValueOnce(cleared(handOff('https://accounts.google.example/auth')))
        .mockResolvedValueOnce(challenged());
      vi.mocked(_futureAuthenticateWithPopup).mockResolvedValue(undefined);

      const signIn = new SignIn();
      const { error } = await signIn.__internal_future.sso({
        strategy: 'oauth_google',
        redirectUrl: 'https://example.com/protected',
        redirectCallbackUrl: 'https://example.com/sso-callback',
        popup,
      });

      expect(error).toBeNull();
      expect(_futureAuthenticateWithPopup).toHaveBeenCalledTimes(1);
      expect(ProtectCheckGate.prototype.resolve).toHaveBeenCalledTimes(1);
      expect(vi.mocked(ProtectCheckGate.prototype.resolve).mock.calls[0][1]).toBe(signIn);
      expect(vi.mocked(_futureAuthenticateWithPopup).mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(ProtectCheckGate.prototype.resolve).mock.invocationCallOrder[0],
      );
    });
  });
});

describe('SignIn Slack workspace hint requests', () => {
  const fetchMock = vi.fn();
  const response = {
    ...new SignIn().__internal_toSnapshot(),
    id: 'signin_slack',
    status: 'needs_first_factor' as const,
    first_factor_verification: {
      ...new SignIn().__internal_toSnapshot().first_factor_verification,
      status: 'unverified' as const,
      external_verification_redirect_url: 'https://slack.com/openid/connect/authorize',
    },
  };
  const jsonResponse = (payload: unknown, status = 200) => ({
    ok: status === 200,
    status,
    headers: new Headers(),
    json: () => Promise.resolve(payload),
  });
  const workspaceResponse = (team: string) => ({
    ...response,
    first_factor_verification: {
      ...response.first_factor_verification,
      status: 'unverified' as const,
      external_verification_redirect_url: `https://slack.com/openid/connect/authorize?team=${team}`,
    },
  });
  const challengedResponse = {
    ...workspaceResponse('TOLD'),
    status: 'needs_protect_check',
    protect_check: { status: 'pending', token: 'challenge', sdk_url: 'https://protect.example/sdk.js' },
  };
  let previousFetch: typeof BaseResource._fetch;
  let previousBaseClerk: typeof BaseResource.clerk;
  let previousClerk: typeof SignIn.clerk;
  const fields = (index = 0) => new URLSearchParams(fetchMock.mock.calls[index][1].body);

  beforeEach(() => {
    previousFetch = BaseResource._fetch;
    previousBaseClerk = BaseResource.clerk;
    previousClerk = SignIn.clerk;
    BaseResource._fetch = resourceFetch;
    fetchMock.mockReset().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: () => Promise.resolve({ client: null, response }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const fapiClient = createFapiClient({
      frontendApi: 'clerk.example.com',
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const clerk = new Clerk('pk_live_Y2xlcmsuZXhhbXBsZS5jb20k');
    clerk.getFapiClient = () => fapiClient;
    clerk.__internal_setCountry = vi.fn();
    clerk.buildUrlWithAuth = url => url;
    clerk.__internal_windowNavigate = vi.fn();
    clerk.client = Client.getOrCreateInstance();
    const environment = new Environment();
    vi.spyOn(clerk, '__internal_environment', 'get').mockReturnValue(environment);
    BaseResource.clerk = SignIn.clerk = clerk;
    vi.spyOn(ProtectCheckGate.prototype, 'resolve').mockResolvedValue(undefined);
  });

  afterEach(() => {
    BaseResource._fetch = previousFetch;
    BaseResource.clerk = previousBaseClerk;
    SignIn.clerk = previousClerk;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(['T123ABC', '', undefined])('serializes a low-level create hint of %s', async slackTeamIdHint => {
    await new SignIn().create({
      strategy: 'oauth_slack',
      redirectUrl: 'https://example.com/callback',
      slackTeamIdHint,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fields().get('slack_team_id_hint')).toBe(slackTeamIdHint ?? null);
    expect(fields().has('slackTeamIdHint')).toBe(false);
  });

  it('serializes a unified low-level create hint', async () => {
    const { error } = await new SignIn().__internal_future.create({
      strategy: 'oauth_slack',
      redirectUrl: 'https://example.com/callback',
      slackTeamIdHint: 'T123ABC',
    });
    expect(error).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fields().get('slack_team_id_hint')).toBe('T123ABC');
  });

  it.each(['redirect', 'popup'] as const)('forwards a hint through legacy %s authentication', async mode => {
    const signIn = new SignIn();
    const params = {
      strategy: 'oauth_slack' as const,
      redirectUrl: 'https://example.com/callback',
      redirectUrlComplete: 'https://example.com/dashboard',
      slackTeamIdHint: 'T123ABC',
    };
    if (mode === 'popup') {
      await signIn.authenticateWithPopup({ ...params, popup: { location: { href: '' } } as Window });
    } else {
      await signIn.authenticateWithRedirect(params);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fields().get('slack_team_id_hint')).toBe('T123ABC');
  });

  it.each(['redirect', 'popup'] as const)('refreshes the workspace on legacy %s continuation', async mode => {
    const signIn = new SignIn();
    const popup = { location: { href: '' } } as Window;
    const params = {
      strategy: 'oauth_slack' as const,
      redirectUrl: 'https://example.com/callback',
      redirectUrlComplete: 'https://example.com/dashboard',
    };
    const authenticate = (slackTeamIdHint: string, continueSignIn = false) =>
      mode === 'popup'
        ? signIn.authenticateWithPopup({ ...params, slackTeamIdHint, continueSignIn, popup })
        : signIn.authenticateWithRedirect({ ...params, slackTeamIdHint, continueSignIn });

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ response: workspaceResponse('T123ABC') }))
      .mockResolvedValueOnce(jsonResponse({ response: workspaceResponse('T456DEF') }));
    await authenticate('T123ABC');
    await authenticate('T456DEF', true);

    expect(fetchMock.mock.calls.map(([url]) => url.pathname)).toEqual([
      '/v1/client/sign_ins',
      '/v1/client/sign_ins/signin_slack/prepare_first_factor',
    ]);
    expect([fields(0).get('slack_team_id_hint'), fields(1).get('slack_team_id_hint')]).toEqual(['T123ABC', 'T456DEF']);
    if (mode === 'popup') {
      expect(popup.location.href).toBe('https://slack.com/openid/connect/authorize?team=T456DEF');
    } else {
      expect(SignIn.clerk.__internal_windowNavigate).toHaveBeenLastCalledWith(
        new URL('https://slack.com/openid/connect/authorize?team=T456DEF'),
      );
    }
  });

  it.each([
    { strategy: 'oauth_slack' as const, slackTeamIdHint: '' },
    { strategy: 'oauth_google' as const, slackTeamIdHint: 'T123ABC' },
  ])('forwards a rejected legacy continuation hint for $strategy with "$slackTeamIdHint"', async params => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ errors: [{ code: 'form_param_value_invalid' }] }, 422));
    const signIn = new SignIn(workspaceResponse('TOLD'));

    await expect(
      signIn.authenticateWithRedirect({
        ...params,
        continueSignIn: true,
        redirectUrl: 'https://example.com/callback',
        redirectUrlComplete: 'https://example.com/dashboard',
      }),
    ).rejects.toMatchObject({ errors: [{ code: 'form_param_value_invalid' }] });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0].pathname).toBe('/v1/client/sign_ins/signin_slack/prepare_first_factor');
    expect(fields().get('strategy')).toBe(params.strategy);
    expect(fields().get('slack_team_id_hint')).toBe(params.slackTeamIdHint);
    expect(SignIn.clerk.__internal_windowNavigate).not.toHaveBeenCalled();
  });

  it('reuses the legacy redirect without a request when continuation omits the hint', async () => {
    const signIn = new SignIn(workspaceResponse('T123ABC'));
    await signIn.authenticateWithRedirect({
      strategy: 'oauth_slack',
      continueSignIn: true,
      redirectUrl: 'https://example.com/callback',
      redirectUrlComplete: 'https://example.com/dashboard',
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(SignIn.clerk.__internal_windowNavigate).toHaveBeenCalledWith(
      new URL('https://slack.com/openid/connect/authorize?team=T123ABC'),
    );
  });

  it('continues the same legacy attempt after Protect without following its stale redirect', async () => {
    const signIn = new SignIn(workspaceResponse('TOLD'));
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ response: challengedResponse }))
      .mockResolvedValueOnce(jsonResponse({ response: { id: 'signin_slack', status: 'needs_first_factor' } }))
      .mockResolvedValueOnce(jsonResponse({ response: workspaceResponse('T456DEF') }));
    const params = {
      strategy: 'oauth_slack' as const,
      continueSignIn: true,
      redirectUrl: 'https://example.com/callback',
      redirectUrlComplete: 'https://example.com/dashboard',
      slackTeamIdHint: 'T456DEF',
    };

    await expect(signIn.authenticateWithRedirect(params)).rejects.toMatchObject({ code: 'protect_check_required' });
    expect(SignIn.clerk.__internal_windowNavigate).not.toHaveBeenCalled();
    await signIn.submitProtectCheck({ proofToken: 'proof' });
    await signIn.authenticateWithRedirect(params);

    expect(fetchMock.mock.calls.map(([url]) => url.pathname)).toEqual([
      '/v1/client/sign_ins/signin_slack/prepare_first_factor',
      '/v1/client/sign_ins/signin_slack/protect_check',
      '/v1/client/sign_ins/signin_slack/prepare_first_factor',
    ]);
    expect(fields(0).get('slack_team_id_hint')).toBe('T456DEF');
    expect(fields(2).get('slack_team_id_hint')).toBe('T456DEF');
    expect(SignIn.clerk.__internal_windowNavigate).toHaveBeenCalledExactlyOnceWith(
      new URL('https://slack.com/openid/connect/authorize?team=T456DEF'),
    );
  });

  it.each(['redirect', 'popup'] as const)('prepares a workspace on an existing unified %s attempt', async mode => {
    const signIn = new SignIn({
      ...new SignIn().__internal_toSnapshot(),
      id: 'signin_slack',
      status: 'needs_first_factor',
    });
    const popup = mode === 'popup' ? ({ location: { href: '' } } as Window) : undefined;
    vi.mocked(_futureAuthenticateWithPopup).mockImplementation((_clerk, params) => {
      params.popup.location.href = params.externalVerificationRedirectURL.toString();
      return Promise.resolve();
    });
    fetchMock.mockResolvedValueOnce(jsonResponse({ response: workspaceResponse('T456DEF') }));
    const { error } = await signIn.__internal_future.sso({
      strategy: 'oauth_slack',
      redirectUrl: 'https://example.com/dashboard',
      redirectCallbackUrl: 'https://example.com/callback',
      slackTeamIdHint: 'T456DEF',
      popup,
    });

    expect(error).toBeNull();
    expect(fetchMock.mock.calls[0][0].pathname).toBe('/v1/client/sign_ins/signin_slack/prepare_first_factor');
    expect(fields().get('slack_team_id_hint')).toBe('T456DEF');
    if (popup) {
      expect(popup.location.href).toBe('https://slack.com/openid/connect/authorize?team=T456DEF');
    } else {
      expect(SignIn.clerk.__internal_windowNavigate).toHaveBeenCalledWith(
        new URL('https://slack.com/openid/connect/authorize?team=T456DEF'),
      );
    }
  });

  it.each([
    { strategy: 'oauth_slack' as const, slackTeamIdHint: '' },
    { strategy: 'oauth_google' as const, slackTeamIdHint: 'T123ABC' },
  ])('forwards a rejected existing unified hint for $strategy with "$slackTeamIdHint"', async params => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ errors: [{ code: 'form_param_value_invalid' }] }, 422));
    const signIn = new SignIn({
      ...new SignIn().__internal_toSnapshot(),
      id: 'signin_slack',
      status: 'needs_first_factor',
    });
    const { error } = await signIn.__internal_future.sso({
      ...params,
      redirectUrl: 'https://example.com/dashboard',
      redirectCallbackUrl: 'https://example.com/callback',
    });

    expect(error).toMatchObject({ errors: [{ code: 'form_param_value_invalid' }] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0].pathname).toBe('/v1/client/sign_ins/signin_slack/prepare_first_factor');
    expect(fields().get('strategy')).toBe(params.strategy);
    expect(fields().get('slack_team_id_hint')).toBe(params.slackTeamIdHint);
    expect(SignIn.clerk.__internal_windowNavigate).not.toHaveBeenCalled();
  });

  it('keeps existing unified reuse without a request when the hint is omitted', async () => {
    const signIn = new SignIn({
      ...new SignIn().__internal_toSnapshot(),
      id: 'signin_slack',
      status: 'needs_first_factor',
    });
    const { error } = await signIn.__internal_future.sso({
      strategy: 'oauth_slack',
      redirectUrl: 'https://example.com/dashboard',
      redirectCallbackUrl: 'https://example.com/callback',
    });

    expect(error).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(SignIn.clerk.__internal_windowNavigate).not.toHaveBeenCalled();
  });

  it('retries unified workspace preparation on the same attempt after Protect', async () => {
    const signIn = new SignIn({
      ...new SignIn().__internal_toSnapshot(),
      id: 'signin_slack',
      status: 'needs_first_factor',
    });
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ response: challengedResponse }))
      .mockResolvedValueOnce(jsonResponse({ response: { id: 'signin_slack', status: 'needs_first_factor' } }))
      .mockResolvedValueOnce(jsonResponse({ response: workspaceResponse('T456DEF') }));
    vi.mocked(ProtectCheckGate.prototype.resolve).mockImplementation(async () => {
      expect(SignIn.clerk.__internal_windowNavigate).not.toHaveBeenCalled();
      if (signIn.protectCheck) {
        await signIn.submitProtectCheck({ proofToken: 'proof' });
      }
    });
    const { error } = await signIn.__internal_future.sso({
      strategy: 'oauth_slack',
      redirectUrl: 'https://example.com/dashboard',
      redirectCallbackUrl: 'https://example.com/callback',
      slackTeamIdHint: 'T456DEF',
      oidcPrompt: 'consent',
    });

    expect(error).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url.pathname)).toEqual([
      '/v1/client/sign_ins/signin_slack/prepare_first_factor',
      '/v1/client/sign_ins/signin_slack/protect_check',
      '/v1/client/sign_ins/signin_slack/prepare_first_factor',
    ]);
    expect(fields(0).get('slack_team_id_hint')).toBe('T456DEF');
    expect(fields(2)).toEqual(fields(0));
    expect(SignIn.clerk.__internal_windowNavigate).toHaveBeenCalledExactlyOnceWith(
      new URL('https://slack.com/openid/connect/authorize?team=T456DEF'),
    );
  });

  it('does not follow a stale unified redirect when Protect resolution fails', async () => {
    const signIn = new SignIn({
      ...new SignIn().__internal_toSnapshot(),
      id: 'signin_slack',
      status: 'needs_first_factor',
    });
    fetchMock.mockResolvedValueOnce(jsonResponse({ response: challengedResponse }));
    vi.mocked(ProtectCheckGate.prototype.resolve).mockRejectedValueOnce(new Error('challenge failed'));
    const { error } = await signIn.__internal_future.sso({
      strategy: 'oauth_slack',
      redirectUrl: 'https://example.com/dashboard',
      redirectCallbackUrl: 'https://example.com/callback',
      slackTeamIdHint: 'T456DEF',
    });

    expect(error).toMatchObject({ message: 'challenge failed' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(SignIn.clerk.__internal_windowNavigate).not.toHaveBeenCalled();
  });

  it('forwards incompatible legacy enterprise hints to first-factor preparation', async () => {
    const signIn = new SignIn();
    signIn.id = 'signin_existing';
    await signIn.authenticateWithRedirect({
      strategy: 'enterprise_sso',
      continueSignIn: true,
      redirectUrl: 'https://example.com/callback',
      redirectUrlComplete: 'https://example.com/dashboard',
      slackTeamIdHint: 'T123ABC',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0].pathname).toBe('/v1/client/sign_ins/signin_existing/prepare_first_factor');
    expect(fields().get('strategy')).toBe('enterprise_sso');
    expect(fields().get('slack_team_id_hint')).toBe('T123ABC');
  });

  it('preserves unsupported legacy social first-factor preparation', () => {
    const signIn = new SignIn();
    signIn.id = 'signin_existing';
    expect(() =>
      signIn.prepareFirstFactor({
        strategy: 'oauth_slack',
        redirectUrl: 'https://example.com/callback',
        actionCompleteRedirectUrl: 'https://example.com/dashboard',
      }),
    ).toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('creates fresh unified attempts for changed workspaces and then omits an absent hint', async () => {
    const signIn = new SignIn();
    for (const slackTeamIdHint of ['T123ABC', 'T456DEF', undefined]) {
      const { error } = await signIn.__internal_future.sso({
        strategy: 'oauth_slack',
        redirectUrl: 'https://example.com/dashboard',
        redirectCallbackUrl: 'https://example.com/callback',
        slackTeamIdHint,
      });
      expect(error).toBeNull();
    }
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.map(([url]) => url.pathname)).toEqual(Array(3).fill('/v1/client/sign_ins'));
    expect([0, 1, 2].map(index => fields(index).get('slack_team_id_hint'))).toEqual(['T123ABC', 'T456DEF', null]);
  });

  it('forwards a unified popup hint to the create request', async () => {
    const popup = { location: { href: '' } } as Window;
    vi.mocked(_futureAuthenticateWithPopup).mockResolvedValue(undefined);
    const { error } = await new SignIn().__internal_future.sso({
      strategy: 'oauth_slack',
      redirectUrl: 'https://example.com/dashboard',
      redirectCallbackUrl: 'https://example.com/callback',
      slackTeamIdHint: 'T123ABC',
      popup,
    });
    expect(error).toBeNull();
    expect(fields().get('slack_team_id_hint')).toBe('T123ABC');
    expect(_futureAuthenticateWithPopup).toHaveBeenCalledWith(SignIn.clerk, expect.objectContaining({ popup }));
  });

  it.each(['oauth_google', 'enterprise_sso'] as const)('forwards incompatible unified %s hints', async strategy => {
    const { error } = await new SignIn().__internal_future.sso({
      strategy,
      redirectUrl: 'https://example.com/dashboard',
      redirectCallbackUrl: 'https://example.com/callback',
      slackTeamIdHint: 'T123ABC',
    });
    expect(error).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(strategy === 'enterprise_sso' ? 2 : 1);
    for (let index = 0; index < fetchMock.mock.calls.length; index++) {
      expect(fields(index).get('strategy')).toBe(strategy);
      expect(fields(index).get('slack_team_id_hint')).toBe('T123ABC');
    }
  });

  it('preserves the hint when unified enterprise preparation retries after a challenge', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: () =>
        Promise.resolve({
          response: {
            id: 'signin_existing',
            status: 'needs_protect_check',
            protect_check: { status: 'pending', token: 'challenge', sdk_url: 'https://protect.example/sdk.js' },
          },
        }),
    });
    const signIn = new SignIn();
    signIn.id = 'signin_existing';
    vi.mocked(ProtectCheckGate.prototype.resolve).mockImplementation(() => {
      signIn.protectCheck = null;
      return Promise.resolve();
    });
    const { error } = await signIn.__internal_future.sso({
      strategy: 'enterprise_sso',
      redirectUrl: 'https://example.com/dashboard',
      redirectCallbackUrl: 'https://example.com/callback',
      slackTeamIdHint: 'T123ABC',
    });
    expect(error).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fields(0).get('slack_team_id_hint')).toBe('T123ABC');
    expect(fields(1).get('slack_team_id_hint')).toBe('T123ABC');
    expect(fetchMock.mock.calls.map(([url]) => url.pathname)).toEqual(
      Array(2).fill('/v1/client/sign_ins/signin_existing/prepare_first_factor'),
    );
  });
});
