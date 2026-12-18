import { createDeferredPromise } from '@clerk/shared/utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Clerk } from '../../clerk';
import { eventBus } from '../../events';
import { createFapiClient } from '../../fapiClient';
import { ProtectCheckGate } from '../../protectCheckGate';
import { signUpErrorSignal, signUpResourceSignal } from '../../signals';
import { BaseResource, Client, Environment } from '../internal';
import { SignUp } from '../SignUp';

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
import { CaptchaChallenge } from '../../../utils/captcha/CaptchaChallenge';

// Mock the CaptchaChallenge module
vi.mock('../../../utils/captcha/CaptchaChallenge', () => ({
  CaptchaChallenge: vi.fn().mockImplementation(function () {
    return {
      managedOrInvisible: vi.fn().mockResolvedValue({
        captchaToken: 'mock_token',
        captchaWidgetType: 'invisible',
      }),
    };
  }),
}));

describe('SignUp', () => {
  beforeEach(() => {
    vi.stubGlobal('Intl', undefined);
  });

  it('can be serialized with JSON.stringify', () => {
    const signUp = new SignUp();
    const snapshot = JSON.stringify(signUp);
    expect(snapshot).toBeDefined();
  });

  it('keeps a null timezone across JSON, resource, and snapshot representations', () => {
    const signUp = new SignUp({ timezone: null } as any);

    expect(signUp.timezone).toBeNull();
    expect(signUp.__internal_toSnapshot().timezone).toBeNull();
  });

  it('defaults a missing timezone from an older snapshot to null', () => {
    const signUp = new SignUp({ id: 'signup_123' } as any);

    expect(signUp.timezone).toBeNull();
    expect(signUp.__internal_toSnapshot().timezone).toBeNull();
  });

  describe('__experimental_getEnterpriseConnections', () => {
    afterEach(() => {
      vi.clearAllMocks();
    });

    it('maps the enterprise connection provider and logo', async () => {
      BaseResource._fetch = vi.fn().mockResolvedValue({
        response: [
          {
            object: 'enterprise_connection',
            id: 'ent_1',
            name: 'Acme',
            provider: 'saml_okta',
            logo_public_url: 'https://img.clerk.com/acme.png',
          },
          { object: 'enterprise_connection', id: 'ent_2', name: 'Globex', provider: 'oauth_microsoft' },
        ],
      });

      const signUp = new SignUp({ id: 'signup_123' } as any);
      const connections = await signUp.__experimental_getEnterpriseConnections();

      expect(
        connections.map(({ id, name, provider, logoPublicUrl }) => ({ id, name, provider, logoPublicUrl })),
      ).toEqual([
        { id: 'ent_1', name: 'Acme', provider: 'saml_okta', logoPublicUrl: 'https://img.clerk.com/acme.png' },
        { id: 'ent_2', name: 'Globex', provider: 'oauth_microsoft', logoPublicUrl: null },
      ]);
    });
  });

  describe('prepareVerification', () => {
    afterEach(() => {
      vi.clearAllMocks();
    });

    it('coalesces concurrent identical preparations', async () => {
      const deferred = createDeferredPromise<any>();
      const mockFetch = vi.fn().mockReturnValue(deferred.promise);
      BaseResource._fetch = mockFetch;

      const signUp = new SignUp({ id: 'signup_123' } as any);
      const params = { strategy: 'email_code' as const };

      const first = signUp.prepareVerification(params);
      const second = signUp.prepareVerification(params);

      expect(mockFetch).toHaveBeenCalledTimes(1);

      deferred.resolve({
        client: null,
        response: { id: 'signup_123' },
      });
      await Promise.all([first, second]);
    });

    it('does not coalesce preparations for different verifications', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signup_123' },
      });
      BaseResource._fetch = mockFetch;

      const signUp = new SignUp({ id: 'signup_123' } as any);

      await Promise.all([
        signUp.prepareVerification({ strategy: 'email_code' }),
        signUp.prepareVerification({ strategy: 'phone_code' }),
      ]);

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('starts a new preparation after the previous request succeeds', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signup_123' },
      });
      BaseResource._fetch = mockFetch;

      const signUp = new SignUp({ id: 'signup_123' } as any);
      const params = { strategy: 'email_code' as const };

      await signUp.prepareVerification(params);
      await signUp.prepareVerification(params);

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('starts a new preparation after the previous request fails', async () => {
      const mockFetch = vi
        .fn()
        .mockRejectedValueOnce(new Error('prepare failed'))
        .mockResolvedValueOnce({
          client: null,
          response: { id: 'signup_123' },
        });
      BaseResource._fetch = mockFetch;

      const signUp = new SignUp({ id: 'signup_123' } as any);
      const params = { strategy: 'email_code' as const };

      await expect(signUp.prepareVerification(params)).rejects.toThrow('prepare failed');
      await signUp.prepareVerification(params);

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('does not coalesce preparations across different sign-up attempts', async () => {
      const deferred = createDeferredPromise<any>();
      const mockFetch = vi.fn().mockReturnValue(deferred.promise);
      BaseResource._fetch = mockFetch;

      const signUp = new SignUp({ id: 'signup_123' } as any);
      const params = { strategy: 'email_code' as const };

      const first = signUp.prepareVerification(params);
      signUp.id = 'signup_456';
      const second = signUp.prepareVerification(params);

      expect(mockFetch).toHaveBeenCalledTimes(2);

      deferred.resolve({
        client: null,
        response: { id: 'signup_456' },
      });
      await Promise.all([first, second]);
    });

    it('coalesces concurrent preparations from the future API', async () => {
      const deferred = createDeferredPromise<any>();
      const mockFetch = vi.fn().mockReturnValue(deferred.promise);
      BaseResource._fetch = mockFetch;

      const signUp = new SignUp({ id: 'signup_123' } as any);

      const first = signUp.__internal_future.sendEmailCode();
      const second = signUp.__internal_future.sendEmailCode();

      expect(mockFetch).toHaveBeenCalledTimes(1);

      deferred.resolve({
        client: null,
        response: { id: 'signup_123' },
      });
      await Promise.all([first, second]);
    });

    it('does not coalesce concurrent verification attempts', async () => {
      const deferred = createDeferredPromise<any>();
      const mockFetch = vi.fn().mockReturnValue(deferred.promise);
      BaseResource._fetch = mockFetch;

      const signUp = new SignUp({ id: 'signup_123' } as any);
      const params = { strategy: 'email_code' as const, code: '123456' };

      const first = signUp.attemptVerification(params);
      const second = signUp.attemptVerification(params);

      expect(mockFetch).toHaveBeenCalledTimes(2);

      deferred.resolve({
        client: null,
        response: { id: 'signup_123' },
      });
      await Promise.all([first, second]);
    });
  });

  describe('authenticateWithRedirect with an OAuth transport', () => {
    afterEach(() => {
      vi.clearAllMocks();
      SignUp.clerk = {} as any;
    });

    it('routes through the transport instead of windowNavigate when one is registered', async () => {
      const open = vi.fn().mockResolvedValue({ callbackUrl: 'myapp://sso-callback' });
      const handleResourceCallback = vi.fn().mockResolvedValue(undefined);
      SignUp.clerk = {
        buildUrlWithAuth: vi.fn(u => u),
        __internal_oauthTransport: { getRedirectUrl: () => 'myapp://sso-callback', open },
        __internal_handleResourceCallback: handleResourceCallback,
        __internal_environment: { displayConfig: { captchaOauthBypass: [] } },
      } as any;

      const mockFetch = vi.fn().mockResolvedValueOnce({
        client: null,
        response: {
          id: 'signup_123',
          verifications: {
            external_account: {
              status: 'unverified',
              external_verification_redirect_url: 'https://provider.example/auth',
            },
          },
        },
      });
      BaseResource._fetch = mockFetch;

      const signUp = new SignUp();
      await signUp.authenticateWithRedirect({
        strategy: 'oauth_google',
        redirectUrl: '/sso-callback',
        redirectUrlComplete: '/',
        __internal_callbackParams: { signInUrl: '/sign-in' },
      } as any);

      expect(open).toHaveBeenCalledWith(new URL('https://provider.example/auth'));
      expect(handleResourceCallback).toHaveBeenCalledWith(signUp, { signInUrl: '/sign-in' });
    });
  });

  describe('create', () => {
    beforeEach(() => {
      SignUp.clerk = {
        __internal_environment: {
          displayConfig: {
            captchaOauthBypass: [],
          },
        },
      } as any;
    });

    afterEach(() => {
      vi.clearAllMocks();
      vi.unstubAllGlobals();
      SignUp.clerk = {} as any;
    });

    it('includes the detected timezone when creating a sign-up', async () => {
      vi.stubGlobal('Intl', {
        DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'America/New_York' }) }),
      });
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signup_123', status: 'missing_requirements' },
      });
      BaseResource._fetch = mockFetch;

      await new SignUp().create({ emailAddress: 'user@example.com' });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.objectContaining({ body: expect.objectContaining({ timezone: 'America/New_York' }) }),
      );
    });

    it('omits timezone when browser detection is unavailable', async () => {
      vi.stubGlobal('Intl', undefined);
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signup_123', status: 'missing_requirements' },
      });
      BaseResource._fetch = mockFetch;

      await new SignUp().create({ emailAddress: 'user@example.com' });

      expect(mockFetch.mock.calls[0][0].body).not.toHaveProperty('timezone');
    });

    it('preserves an explicitly supplied timezone when creating a sign-up', async () => {
      vi.stubGlobal('Intl', {
        DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'America/New_York' }) }),
      });
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signup_123', status: 'missing_requirements' },
      });
      BaseResource._fetch = mockFetch;

      await new SignUp().create({ emailAddress: 'user@example.com', timezone: 'Europe/Paris' });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.objectContaining({ body: expect.objectContaining({ timezone: 'Europe/Paris' }) }),
      );
    });

    it.each([
      { strategy: 'email_code', label: 'email_code' },
      { strategy: 'email_link', label: 'email_link' },
      { strategy: 'phone_code', label: 'phone_code' },
      { strategy: 'web3_metamask_signature', label: 'web3_metamask_signature' },
      { strategy: 'web3_coinbase_wallet_signature', label: 'web3_coinbase_wallet_signature' },
    ])('skips captcha challenge for $label transfer (sign_up_if_missing)', async ({ strategy }) => {
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signup_123', status: 'missing_requirements' },
      });
      BaseResource._fetch = mockFetch;
      SignUp.clerk = {
        client: {
          signIn: {
            firstFactorVerification: {
              status: 'transferable',
              strategy,
            },
          },
        },
        __internal_environment: {
          displayConfig: {
            captchaOauthBypass: ['oauth_google', 'oauth_apple'],
          },
        },
      } as any;

      const signUp = new SignUp();
      await signUp.create({ transfer: true });

      expect(CaptchaChallenge).not.toHaveBeenCalled();
    });

    it('skips captcha challenge for oauth transfer when strategy is in captchaOauthBypass', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signup_123', status: 'missing_requirements' },
      });
      BaseResource._fetch = mockFetch;
      SignUp.clerk = {
        client: {
          signIn: {
            firstFactorVerification: {
              status: 'transferable',
              strategy: 'oauth_google',
            },
          },
        },
        __internal_environment: {
          displayConfig: {
            captchaOauthBypass: ['oauth_google', 'oauth_apple'],
          },
        },
      } as any;

      const signUp = new SignUp();
      await signUp.create({ transfer: true });

      expect(CaptchaChallenge).not.toHaveBeenCalled();
    });

    it('does not skip captcha challenge for enterprise_sso transfer', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: { id: 'signup_123', status: 'missing_requirements' },
      });
      BaseResource._fetch = mockFetch;
      SignUp.clerk = {
        client: {
          signIn: {
            firstFactorVerification: {
              status: 'transferable',
              strategy: 'enterprise_sso',
            },
          },
        },
        __internal_environment: {
          displayConfig: {
            captchaOauthBypass: [],
          },
        },
      } as any;

      const signUp = new SignUp();
      await signUp.create({ transfer: true });

      expect(CaptchaChallenge).toHaveBeenCalledWith(SignUp.clerk);
    });
  });

  describe('SignUpFuture', () => {
    it('can be serialized with JSON.stringify', () => {
      const signUp = new SignUp();
      const snapshot = JSON.stringify(signUp.__internal_future);
      expect(snapshot).toBeDefined();
    });

    describe('create', () => {
      beforeEach(() => {
        SignUp.clerk = {
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;
      });

      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
        SignUp.clerk = {} as any;
      });

      it('includes locale in request when navigator.language is available', async () => {
        vi.stubGlobal('navigator', { language: 'fr-FR' });

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.create({ emailAddress: 'user@example.com' });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              emailAddress: 'user@example.com',
              locale: 'fr-FR',
            }),
          }),
        );
      });

      it('excludes locale from request when navigator.language is empty', async () => {
        vi.stubGlobal('navigator', { language: '' });

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.create({ emailAddress: 'user@example.com' });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.not.objectContaining({
              locale: expect.anything(),
            }),
          }),
        );
      });

      it('includes the detected timezone when creating a sign-up', async () => {
        vi.stubGlobal('Intl', {
          DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'America/New_York' }) }),
        });
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;

        await new SignUp().__internal_future.create({ emailAddress: 'user@example.com' });

        expect(mockFetch.mock.calls[0][0].body).toHaveProperty('timezone', 'America/New_York');
      });

      it('preserves an explicitly supplied timezone when creating a sign-up', async () => {
        vi.stubGlobal('Intl', {
          DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'America/New_York' }) }),
        });
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;

        await new SignUp().__internal_future.create({
          emailAddress: 'user@example.com',
          timezone: 'Europe/Paris',
        });

        expect(mockFetch.mock.calls[0][0].body).toHaveProperty('timezone', 'Europe/Paris');
      });

      it('returns error property on success', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        const result = await signUp.__internal_future.create({ emailAddress: 'user@example.com' });

        expect(result).toHaveProperty('error', null);
      });

      it('runs captcha challenge when bypass is not enabled', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.create({ emailAddress: 'user@example.com' });

        expect(CaptchaChallenge).toHaveBeenCalledWith(SignUp.clerk);
        const challengeInstance = vi.mocked(CaptchaChallenge).mock.results[0]?.value as {
          managedOrInvisible: ReturnType<typeof vi.fn>;
        };
        expect(challengeInstance.managedOrInvisible).toHaveBeenCalledWith({ action: 'signup' });
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaToken', 'mock_token');
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaWidgetType', 'invisible');
      });

      it('skips captcha challenge when client captcha bypass is enabled', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;
        SignUp.clerk = {
          client: {
            captchaBypass: true,
          },
        } as any;

        const signUp = new SignUp();
        await signUp.__internal_future.create({ emailAddress: 'user@example.com' });

        expect(CaptchaChallenge).not.toHaveBeenCalled();
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaToken', undefined);
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaWidgetType', undefined);
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaError', undefined);
      });

      it.each([
        { strategy: 'email_code', label: 'email_code' },
        { strategy: 'email_link', label: 'email_link' },
        { strategy: 'phone_code', label: 'phone_code' },
        { strategy: 'web3_metamask_signature', label: 'web3_metamask_signature' },
        { strategy: 'web3_coinbase_wallet_signature', label: 'web3_coinbase_wallet_signature' },
      ])('skips captcha challenge for $label transfer (sign_up_if_missing)', async ({ strategy }) => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;
        SignUp.clerk = {
          client: {
            signIn: {
              firstFactorVerification: {
                status: 'transferable',
                strategy,
              },
            },
          },
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: ['oauth_google', 'oauth_apple'],
            },
          },
        } as any;

        const signUp = new SignUp();
        await signUp.__internal_future.create({ transfer: true });

        expect(CaptchaChallenge).not.toHaveBeenCalled();
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaToken', undefined);
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaWidgetType', undefined);
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaError', undefined);
      });

      it('skips captcha challenge for oauth transfer when strategy is in captchaOauthBypass', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;
        SignUp.clerk = {
          client: {
            signIn: {
              firstFactorVerification: {
                status: 'transferable',
                strategy: 'oauth_google',
              },
            },
          },
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: ['oauth_google', 'oauth_apple'],
            },
          },
        } as any;

        const signUp = new SignUp();
        await signUp.__internal_future.create({ transfer: true });

        expect(CaptchaChallenge).not.toHaveBeenCalled();
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaToken', undefined);
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaWidgetType', undefined);
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaError', undefined);
      });

      it('does not skip captcha challenge for enterprise_sso transfer', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;
        SignUp.clerk = {
          client: {
            signIn: {
              firstFactorVerification: {
                status: 'transferable',
                strategy: 'enterprise_sso',
              },
            },
          },
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;

        const signUp = new SignUp();
        await signUp.__internal_future.create({ transfer: true });

        expect(CaptchaChallenge).toHaveBeenCalledWith(SignUp.clerk);
      });
    });

    describe('update', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
        SignUp.clerk = {} as any;
      });

      it('patches the active sign up resource', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', first_name: 'Ada' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp({ id: 'signup_123' } as any);
        await signUp.__internal_future.update({ firstName: 'Ada' });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'PATCH',
            path: '/client/sign_ups/signup_123',
            body: expect.objectContaining({
              firstName: 'Ada',
            }),
          }),
        );
      });
    });

    describe('sendPhoneCode', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('calls prepare verification directly even with no existing signup', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.verifications.sendPhoneCode({ phoneNumber: '+15551234567' });

        // Should call prepare verification directly
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'phone_code',
              channel: 'sms',
            }),
          }),
        );
      });

      it('uses existing signup when already created', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp({ id: 'signup_123' } as any);
        await signUp.__internal_future.verifications.sendPhoneCode({ phoneNumber: '+15551234567' });

        // Should only call prepare verification, not create signup
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups/signup_123/prepare_verification',
            signal: expect.any(AbortSignal),
            body: expect.objectContaining({
              strategy: 'phone_code',
            }),
          }),
        );
      });
    });

    describe('sendEmailLink', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('prepares email link verification with absolute redirectUrl', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp({ id: 'signup_123' } as any);
        await signUp.__internal_future.verifications.sendEmailLink({ verificationUrl: '/verify' });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ups/signup_123/prepare_verification',
          signal: expect.any(AbortSignal),
          body: {
            strategy: 'email_link',
            redirectUrl: 'https://example.com/verify',
          },
        });
      });

      it('keeps absolute verificationUrl unchanged', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp({ id: 'signup_123' } as any);
        await signUp.__internal_future.verifications.sendEmailLink({
          verificationUrl: 'https://other.com/verify',
        });

        expect(mockFetch).toHaveBeenCalledWith({
          method: 'POST',
          path: '/client/sign_ups/signup_123/prepare_verification',
          signal: expect.any(AbortSignal),
          body: {
            strategy: 'email_link',
            redirectUrl: 'https://other.com/verify',
          },
        });
      });
    });

    describe('waitForEmailLinkVerification', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      it('polls until email verification status is verified', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: { email_address: { status: 'unverified' } },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: { email_address: { status: 'verified' } },
            },
          });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp({ id: 'signup_123' } as any);
        await signUp.__internal_future.verifications.waitForEmailLinkVerification();

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'GET',
            path: '/client/sign_ups/signup_123',
          }),
          expect.anything(),
        );
      });

      it('polls until email verification status is expired', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: { email_address: { status: 'unverified' } },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: { email_address: { status: 'expired' } },
            },
          });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp({ id: 'signup_123' } as any);
        await signUp.__internal_future.verifications.waitForEmailLinkVerification();

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'GET',
            path: '/client/sign_ups/signup_123',
          }),
          expect.anything(),
        );
      });
    });

    describe('emailLinkVerification', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
        SignUp.clerk = {} as any;
      });

      it('returns verification data when query params are present', () => {
        vi.stubGlobal('window', {
          location: {
            href: 'https://example.com?__clerk_status=verified&__clerk_created_session=sess_123',
          },
        });

        SignUp.clerk = {
          client: {
            sessions: [{ id: 'sess_123' }],
          },
        } as any;

        const signUp = new SignUp();
        const verification = signUp.__internal_future.verifications.emailLinkVerification;

        expect(verification).toEqual({
          status: 'verified',
          createdSessionId: 'sess_123',
          verifiedFromTheSameClient: true,
        });
      });
    });

    describe('sso', () => {
      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
        SignUp.clerk = {} as any;
      });

      it('handles relative redirectUrl by converting to absolute', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockBuildUrlWithAuth = vi.fn().mockReturnValue('https://example.com/sso-callback');
        SignUp.clerk = {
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
            id: 'signup_123',
            verifications: {
              externalAccount: {
                status: 'unverified',
                externalVerificationRedirectURL: 'https://sso.example.com/auth',
              },
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: '/complete',
          redirectCallbackUrl: '/sso-callback',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'oauth_google',
              redirectUrl: 'https://example.com/sso-callback',
              actionCompleteRedirectUrl: 'https://example.com/complete',
            }),
          }),
        );
      });

      it('prepares browser OAuth handoff for non-popup sso redirects', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const prepareHandoff = vi
          .fn()
          .mockResolvedValue('https://example.com/complete?__clerk_key_oauth_state=state456');
        SignUp.clerk = {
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
            id: 'signup_123',
            verifications: {
              externalAccount: {
                status: 'unverified',
                externalVerificationRedirectURL: 'https://sso.example.com/auth',
              },
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: '/complete',
          redirectCallbackUrl: '/sso-callback',
        });

        expect(prepareHandoff).toHaveBeenCalledWith('https://example.com/complete');
        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            body: expect.objectContaining({
              actionCompleteRedirectUrl: 'https://example.com/complete?__clerk_key_oauth_state=state456',
            }),
          }),
        );
      });

      it.each(['saml', 'enterprise_sso'] as const)(
        'does not prepare browser OAuth handoff for %s sso redirects',
        async strategy => {
          vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

          const prepareHandoff = vi.fn();
          SignUp.clerk = {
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
              id: 'signup_saml_123',
              verifications: {
                externalAccount: {
                  status: 'unverified',
                  externalVerificationRedirectURL: 'https://idp.example.com/saml',
                },
              },
            },
          });
          BaseResource._fetch = mockFetch;

          const signUp = new SignUp();
          await signUp.__internal_future.sso({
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

      it('handles absolute redirectUrl without modification', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockBuildUrlWithAuth = vi.fn().mockReturnValue('https://example.com/sso-callback');
        SignUp.clerk = {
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
            id: 'signup_123',
            verifications: {
              externalAccount: {
                status: 'unverified',
                externalVerificationRedirectURL: 'https://sso.example.com/auth',
              },
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: 'https://other.com/complete',
          redirectCallbackUrl: '/sso-callback',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'oauth_google',
              redirectUrl: 'https://example.com/sso-callback',
              actionCompleteRedirectUrl: 'https://other.com/complete',
            }),
          }),
        );
      });

      it('includes browser locale when creating a new signup', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });
        vi.stubGlobal('navigator', { language: 'fr-FR' });

        const mockBuildUrlWithAuth = vi.fn().mockReturnValue('https://example.com/sso-callback');
        SignUp.clerk = {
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
            id: 'signup_123',
            verifications: {
              externalAccount: {
                status: 'unverified',
                externalVerificationRedirectURL: 'https://sso.example.com/auth',
              },
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: '/complete',
          redirectCallbackUrl: '/sso-callback',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'oauth_google',
              locale: 'fr-FR',
            }),
          }),
        );
      });

      it('prefers an explicitly provided locale over the browser locale', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });
        vi.stubGlobal('navigator', { language: 'fr-FR' });

        const mockBuildUrlWithAuth = vi.fn().mockReturnValue('https://example.com/sso-callback');
        SignUp.clerk = {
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
            id: 'signup_123',
            verifications: {
              externalAccount: {
                status: 'unverified',
                externalVerificationRedirectURL: 'https://sso.example.com/auth',
              },
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: '/complete',
          redirectCallbackUrl: '/sso-callback',
          locale: 'el-GR',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'oauth_google',
              locale: 'el-GR',
            }),
          }),
        );
      });

      it('does not forward locale defaults or an explicit timezone when continuing an existing signup', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });
        vi.stubGlobal('navigator', { language: 'fr-FR' });

        const mockBuildUrlWithAuth = vi.fn().mockReturnValue('https://example.com/sso-callback');
        SignUp.clerk = {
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
            id: 'signup_123',
            verifications: {
              externalAccount: {
                status: 'unverified',
                externalVerificationRedirectURL: 'https://sso.example.com/auth',
              },
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp({ id: 'signup_123' } as any);
        await signUp.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: '/complete',
          redirectCallbackUrl: '/sso-callback',
          timezone: 'Europe/Paris',
        } as any);

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'PATCH',
            path: '/client/sign_ups/signup_123',
            body: expect.not.objectContaining({
              locale: expect.anything(),
            }),
          }),
        );
        expect(mockFetch.mock.calls[0][0].body).not.toHaveProperty('timezone');
      });

      it('continues an existing sign up via the resource URL', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockBuildUrlWithAuth = vi.fn().mockReturnValue('https://example.com/sso-callback');
        SignUp.clerk = {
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
            id: 'signup_123',
            verifications: {
              external_account: {
                status: 'complete',
              },
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp({ id: 'signup_123' } as any);
        await signUp.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: '/complete',
          redirectCallbackUrl: '/sso-callback',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'PATCH',
            path: '/client/sign_ups/signup_123',
            body: expect.objectContaining({
              strategy: 'oauth_google',
              redirectUrl: 'https://example.com/sso-callback',
              actionCompleteRedirectUrl: 'https://example.com/complete',
            }),
          }),
        );
      });

      it('continues a ticket sign up with sso via the resource URL', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockBuildUrlWithAuth = vi.fn().mockReturnValue('https://example.com/sso-callback');
        SignUp.clerk = {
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
            response: { id: 'signup_123' },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                external_account: {
                  status: 'complete',
                },
              },
            },
          });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.ticket({ ticket: 'provided_ticket' });
        await signUp.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: '/complete',
          redirectCallbackUrl: '/sso-callback',
        });

        expect(mockFetch).toHaveBeenNthCalledWith(
          1,
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'ticket',
              ticket: 'provided_ticket',
            }),
          }),
        );
        expect(mockFetch).toHaveBeenNthCalledWith(
          2,
          expect.objectContaining({
            method: 'PATCH',
            path: '/client/sign_ups/signup_123',
            body: expect.objectContaining({
              strategy: 'oauth_google',
            }),
          }),
        );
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

        SignUp.clerk = {
          buildUrlWithAuth: mockBuildUrlWithAuth,
          buildUrl: vi.fn().mockImplementation(path => 'https://example.com' + path),
          frontendApi: 'clerk.example.com',
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
            reload: vi.fn().mockResolvedValue({}),
          },
        } as any;

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: {
            id: 'signup_123',
            verifications: {
              external_account: {
                status: 'unverified',
                external_verification_redirect_url: 'https://sso.example.com/auth',
              },
            },
          },
        });
        BaseResource._fetch = mockFetch;

        vi.mocked(_futureAuthenticateWithPopup).mockImplementation(async (_clerk, params) => {
          // Simulate the actual behavior of setting popup href
          params.popup.location.href = params.externalVerificationRedirectURL.toString();
        });

        const signUp = new SignUp();
        const result = await signUp.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: 'https://complete.example.com',
          redirectCallbackUrl: '/sso-callback',
          popup: mockPopup,
        });

        expect(result.error).toBeNull();
        expect(_futureAuthenticateWithPopup).toHaveBeenCalledWith(
          SignUp.clerk,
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

      it('skips captcha challenge for strategies configured in captcha oauth bypass', async () => {
        vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

        const mockBuildUrlWithAuth = vi.fn().mockReturnValue('https://example.com/sso-callback');
        SignUp.clerk = {
          buildUrlWithAuth: mockBuildUrlWithAuth,
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: ['oauth_google'],
            },
          },
        } as any;

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: {
            id: 'signup_123',
            verifications: {
              externalAccount: {
                status: 'complete',
              },
            },
          },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.sso({
          strategy: 'oauth_google',
          redirectUrl: '/complete',
          redirectCallbackUrl: '/sso-callback',
        });

        expect(CaptchaChallenge).not.toHaveBeenCalled();
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaToken', undefined);
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaWidgetType', undefined);
        expect(mockFetch.mock.calls[0]?.[0].body).toHaveProperty('captchaError', undefined);
      });
    });

    describe('web3', () => {
      beforeEach(() => {
        SignUp.clerk = {
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;
      });

      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('authenticates with metamask strategy', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified', message: 'nonce_123' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signup_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        const mockGenerateSignature = vi.fn().mockResolvedValue('signature_123');
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getMetamaskIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithMetamask: mockGenerateSignature,
        } as any);

        const signUp = new SignUp();
        await signUp.__internal_future.web3({ strategy: 'web3_metamask_signature' });

        // Verify signature generation was called
        expect(mockGenerateSignature).toHaveBeenCalled();
      });

      it('authenticates with coinbase_wallet strategy', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified', message: 'nonce_123' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signup_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        const mockGenerateSignature = vi.fn().mockResolvedValue('signature_123');
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getCoinbaseWalletIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithCoinbaseWallet: mockGenerateSignature,
        } as any);

        const signUp = new SignUp();
        await signUp.__internal_future.web3({ strategy: 'web3_coinbase_wallet_signature' });

        // Verify signature generation was called
        expect(mockGenerateSignature).toHaveBeenCalled();
      });

      it('authenticates with base strategy', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified', message: 'nonce_123' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signup_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        const mockGenerateSignature = vi.fn().mockResolvedValue('signature_123');
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getBaseIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithBase: mockGenerateSignature,
        } as any);

        const signUp = new SignUp();
        await signUp.__internal_future.web3({ strategy: 'web3_base_signature' });

        // Verify signature generation was called
        expect(mockGenerateSignature).toHaveBeenCalled();
      });

      it('authenticates with okx_wallet strategy', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified', message: 'nonce_123' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signup_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        const mockGenerateSignature = vi.fn().mockResolvedValue('signature_123');
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getOKXWalletIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithOKXWallet: mockGenerateSignature,
        } as any);

        const signUp = new SignUp();
        await signUp.__internal_future.web3({ strategy: 'web3_okx_wallet_signature' });

        // Verify signature generation was called
        expect(mockGenerateSignature).toHaveBeenCalled();
      });

      it('retries coinbase_wallet signature on error code 4001', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified', message: 'nonce_123' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signup_123', status: 'complete' },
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

        const signUp = new SignUp();
        await signUp.__internal_future.web3({ strategy: 'web3_coinbase_wallet_signature' });

        // Verify signature generation was called twice (initial + retry)
        expect(mockGenerateSignature).toHaveBeenCalledTimes(2);
      });

      it('does not retry coinbase_wallet signature on non-4001 error', async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified', message: 'nonce_123' },
              },
            },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        const mockError = { code: 5000, message: 'Other error' };
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getCoinbaseWalletIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithCoinbaseWallet: vi.fn().mockRejectedValue(mockError),
        } as any);

        const signUp = new SignUp();
        const result = await signUp.__internal_future.web3({ strategy: 'web3_coinbase_wallet_signature' });

        // Verify error is returned without retry
        expect(result.error).toBeTruthy();
      });

      it('passes locale and name params through to the created signup', async () => {
        vi.stubGlobal('navigator', { language: 'fr-FR' });

        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: {
              id: 'signup_123',
              verifications: {
                web3_wallet: { status: 'unverified', message: 'nonce_123' },
              },
            },
          })
          .mockResolvedValueOnce({
            client: null,
            response: { id: 'signup_123', status: 'complete' },
          });
        BaseResource._fetch = mockFetch;

        const utilsModule = await import('../../../utils');
        vi.spyOn(utilsModule, 'web3').mockReturnValue({
          getMetamaskIdentifier: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
          generateSignatureWithMetamask: vi.fn().mockResolvedValue('signature_123'),
        } as any);

        const signUp = new SignUp();
        await signUp.__internal_future.web3({
          strategy: 'web3_metamask_signature',
          firstName: 'Vitalik',
          lastName: 'Nakamoto',
          locale: 'el-GR',
        });

        expect(mockFetch).toHaveBeenNthCalledWith(
          1,
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              firstName: 'Vitalik',
              lastName: 'Nakamoto',
              locale: 'el-GR',
            }),
          }),
        );
      });
    });

    describe('password', () => {
      beforeEach(() => {
        SignUp.clerk = {
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;
      });

      afterEach(() => {
        vi.clearAllMocks();
        vi.unstubAllGlobals();
      });

      it('ignores an explicit timezone and detects the browser timezone when creating with a password', async () => {
        vi.stubGlobal('Intl', {
          DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'America/New_York' }) }),
        });
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.password({
          password: 'test-password-123',
          timezone: 'Europe/Paris',
        } as any);

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'password',
              password: 'test-password-123',
            }),
          }),
        );
        expect(mockFetch.mock.calls[0][0].body).toHaveProperty('timezone', 'America/New_York');
      });

      it('returns error property on success', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        const result = await signUp.__internal_future.password({ password: 'test-password-123' });

        expect(result).toHaveProperty('error', null);
      });

      it('includes browser locale when creating a new signup', async () => {
        vi.stubGlobal('navigator', { language: 'fr-FR' });

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.password({ password: 'test-password-123' });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'password',
              locale: 'fr-FR',
            }),
          }),
        );
      });

      it('prefers an explicitly provided locale over the browser locale', async () => {
        vi.stubGlobal('navigator', { language: 'fr-FR' });

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.password({ password: 'test-password-123', locale: 'el-GR' });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'password',
              locale: 'el-GR',
            }),
          }),
        );
      });

      it('does not inject browser locale when updating an existing signup', async () => {
        vi.stubGlobal('navigator', { language: 'fr-FR' });

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123', status: 'missing_requirements' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp({ id: 'signup_123' } as any);
        await signUp.__internal_future.password({ password: 'test-password-123' });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'PATCH',
            path: '/client/sign_ups/signup_123',
            body: expect.not.objectContaining({
              locale: expect.anything(),
            }),
          }),
        );
      });
    });

    describe('ticket', () => {
      beforeEach(() => {
        SignUp.clerk = {
          __internal_environment: {
            displayConfig: {
              captchaOauthBypass: [],
            },
          },
        } as any;
      });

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

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.ticket();

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'ticket',
              ticket: 'ticket_from_query',
            }),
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

        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.ticket({ ticket: 'provided_ticket', firstName: 'Test' });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'ticket',
              ticket: 'provided_ticket',
              firstName: 'Test',
            }),
          }),
        );
      });

      it('forces the ticket strategy', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
          client: null,
          response: { id: 'signup_123' },
        });
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp();
        await signUp.__internal_future.ticket({ strategy: 'oauth_google', ticket: 'provided_ticket' } as any);

        expect(mockFetch).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'POST',
            path: '/client/sign_ups',
            body: expect.objectContaining({
              strategy: 'ticket',
              ticket: 'provided_ticket',
            }),
          }),
        );
      });
    });

    describe('finalize', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      it('calls setActive with created session ID', async () => {
        const mockSetActive = vi.fn().mockResolvedValue({});

        SignUp.clerk = {
          setActive: mockSetActive,
        } as any;

        const signUp = new SignUp({ id: 'signup_123', created_session_id: 'session_123' } as any);
        await signUp.__internal_future.finalize();

        expect(mockSetActive).toHaveBeenCalledWith({ session: 'session_123', navigate: undefined });
      });

      it('passes navigate parameter to setActive', async () => {
        const mockSetActive = vi.fn().mockResolvedValue({});
        const mockNavigate = vi.fn();

        SignUp.clerk = {
          setActive: mockSetActive,
        } as any;

        const signUp = new SignUp({ id: 'signup_123', created_session_id: 'session_123' } as any);
        await signUp.__internal_future.finalize({ navigate: mockNavigate });

        expect(mockSetActive).toHaveBeenCalledWith({ session: 'session_123', navigate: mockNavigate });
      });

      it('returns error when no created session ID', async () => {
        const signUp = new SignUp({ id: 'signup_123' } as any);

        const result = await signUp.__internal_future.finalize();

        expect(result.error).toBeInstanceOf(Error);
      });
    });

    describe('reset', () => {
      let mockClient: { signUp: SignUp; resetSignUp: ReturnType<typeof vi.fn> };

      beforeEach(() => {
        // Set up mock client with resetSignUp method that simulates what the real
        // Client.resetSignUp does: creates a new SignUp, updates signals via events,
        // and the State class responds by updating the actual signal values
        mockClient = {
          signUp: new SignUp(null),
          resetSignUp: vi.fn().mockImplementation(function (this: typeof mockClient) {
            const newSignUp = new SignUp(null);
            this.signUp = newSignUp;
            // Emit events like the real implementation
            eventBus.emit('resource:error', { resource: newSignUp, error: null });
            // Also update signals directly since State isn't set up in tests
            signUpResourceSignal({ resource: newSignUp });
            signUpErrorSignal({ error: null });
          }),
        };
        SignUp.clerk = {
          client: mockClient,
        } as any;
      });

      afterEach(() => {
        vi.clearAllMocks();
        vi.restoreAllMocks();
        // Reset signals to initial state
        signUpResourceSignal({ resource: null });
        signUpErrorSignal({ error: null });
      });

      it('does NOT emit resource:fetch with status fetching', async () => {
        const emitSpy = vi.spyOn(eventBus, 'emit');
        const mockFetch = vi.fn();
        BaseResource._fetch = mockFetch;

        const signUp = new SignUp({ id: 'signup_123', status: 'missing_requirements' } as any);
        await signUp.__internal_future.reset();

        // Verify that resource:fetch was NOT called with status: 'fetching'
        const fetchingCalls = emitSpy.mock.calls.filter(
          call => call[0] === 'resource:fetch' && call[1]?.status === 'fetching',
        );
        expect(fetchingCalls).toHaveLength(0);
        // Verify no API calls were made
        expect(mockFetch).not.toHaveBeenCalled();
      });

      it('clears any previous errors by updating signUpErrorSignal', async () => {
        // Set an initial error
        signUpErrorSignal({ error: new Error('Previous error') });
        expect(signUpErrorSignal().error).toBeTruthy();

        const signUp = new SignUp({ id: 'signup_123', status: 'missing_requirements' } as any);
        await signUp.__internal_future.reset();

        // Verify that error signal was cleared
        expect(signUpErrorSignal().error).toBeNull();
      });

      it('returns error: null on success', async () => {
        const signUp = new SignUp({ id: 'signup_123', status: 'missing_requirements' } as any);
        const result = await signUp.__internal_future.reset();

        expect(result).toHaveProperty('error', null);
      });

      it('resets an existing signup with data to a fresh null state', async () => {
        const signUp = new SignUp({
          id: 'signup_123',
          status: 'missing_requirements',
          email_address: 'user@example.com',
          first_name: 'John',
        } as any);

        // Verify initial state
        expect(signUp.id).toBe('signup_123');
        expect(signUp.emailAddress).toBe('user@example.com');
        expect(signUp.firstName).toBe('John');

        await signUp.__internal_future.reset();

        // Verify that signUpResourceSignal was updated with a new SignUp(null) instance
        const updatedSignUp = signUpResourceSignal().resource;
        expect(updatedSignUp).toBeInstanceOf(SignUp);
        expect(updatedSignUp?.id).toBeUndefined();
        expect(updatedSignUp?.status).toBeNull();
        expect(updatedSignUp?.emailAddress).toBeNull();
        expect(updatedSignUp?.firstName).toBeNull();
        expect(updatedSignUp?.lastName).toBeNull();
        expect(updatedSignUp?.phoneNumber).toBeNull();
      });

      it('updates clerk.client.signUp with the fresh null instance', async () => {
        const originalSignUp = new SignUp({
          id: 'signup_123',
          status: 'missing_requirements',
          email_address: 'user@example.com',
          first_name: 'John',
        } as any);
        mockClient.signUp = originalSignUp;

        // Verify initial state
        expect(mockClient.signUp.id).toBe('signup_123');
        expect(mockClient.signUp.status).toBe('missing_requirements');
        expect(mockClient.signUp.emailAddress).toBe('user@example.com');

        await originalSignUp.__internal_future.reset();

        // Verify that clerk.client.signUp was updated with a new SignUp(null) instance
        expect(mockClient.signUp).toBeInstanceOf(SignUp);
        expect(mockClient.signUp.id).toBeUndefined();
        expect(mockClient.signUp.status).toBeNull();
        expect(mockClient.signUp.emailAddress).toBeNull();
        expect(mockClient.signUp.firstName).toBeNull();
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
      const signUp = new SignUp({
        id: 'signup_123',
        object: 'sign_up',
        status: 'missing_requirements',
        required_fields: [],
        optional_fields: [],
        missing_fields: ['protect_check'],
        unverified_fields: [],
        username: null,
        first_name: null,
        last_name: null,
        email_address: 'test@example.com',
        phone_number: null,
        web3_wallet: null,
        external_account_strategy: null,
        external_account: null,
        has_password: false,
        unsafe_metadata: {},
        created_session_id: null,
        created_user_id: null,
        abandon_at: null,
        legal_accepted_at: null,
        locale: null,
        verifications: null,
        protect_check: {
          status: 'pending',
          token: 'challenge-token-abc',
          sdk_url: 'https://sdk.example.com/challenge.js',
          expires_at: 1741564800000,
          ui_hints: { theme: 'dark' },
        },
      });

      expect(signUp.protectCheck).not.toBeNull();
      expect(signUp.protectCheck?.status).toBe('pending');
      expect(signUp.protectCheck?.token).toBe('challenge-token-abc');
      expect(signUp.protectCheck?.sdkUrl).toBe('https://sdk.example.com/challenge.js');
      expect(signUp.protectCheck?.expiresAt).toBe(1741564800000);
      expect(signUp.protectCheck?.uiHints).toEqual({ theme: 'dark' });
      expect(signUp.missingFields).toContain('protect_check');
    });

    it('handles protect_check with optional expires_at and ui_hints omitted', () => {
      const signUp = new SignUp({
        id: 'signup_123',
        object: 'sign_up',
        status: 'missing_requirements',
        required_fields: [],
        optional_fields: [],
        missing_fields: ['protect_check'],
        unverified_fields: [],
        username: null,
        first_name: null,
        last_name: null,
        email_address: null,
        phone_number: null,
        web3_wallet: null,
        external_account_strategy: null,
        external_account: null,
        has_password: false,
        unsafe_metadata: {},
        created_session_id: null,
        created_user_id: null,
        abandon_at: null,
        legal_accepted_at: null,
        locale: null,
        verifications: null,
        protect_check: {
          status: 'pending',
          token: 'minimal-token',
          sdk_url: 'https://example.com/sdk.js',
        },
      });

      expect(signUp.protectCheck?.status).toBe('pending');
      expect(signUp.protectCheck?.token).toBe('minimal-token');
      expect(signUp.protectCheck?.expiresAt).toBeUndefined();
      expect(signUp.protectCheck?.uiHints).toBeUndefined();

      // Snapshot omits the optional fields when absent
      const snapshot = signUp.__internal_toSnapshot();
      expect(snapshot.protect_check).toEqual({
        status: 'pending',
        token: 'minimal-token',
        sdk_url: 'https://example.com/sdk.js',
      });
    });

    it('sets protectCheck to null when not present in JSON', () => {
      const signUp = new SignUp({
        id: 'signup_123',
        object: 'sign_up',
        status: 'missing_requirements',
        required_fields: [],
        optional_fields: [],
        missing_fields: [],
        unverified_fields: [],
        username: null,
        first_name: null,
        last_name: null,
        email_address: null,
        phone_number: null,
        web3_wallet: null,
        external_account_strategy: null,
        external_account: null,
        has_password: false,
        unsafe_metadata: {},
        created_session_id: null,
        created_user_id: null,
        abandon_at: null,
        legal_accepted_at: null,
        locale: null,
        verifications: null,
        protect_check: null,
      });

      expect(signUp.protectCheck).toBeNull();
    });

    it('round-trips protectCheck through snapshot', () => {
      const signUp = new SignUp({
        id: 'signup_123',
        object: 'sign_up',
        status: 'missing_requirements',
        required_fields: [],
        optional_fields: [],
        missing_fields: ['protect_check'],
        unverified_fields: [],
        username: null,
        first_name: null,
        last_name: null,
        email_address: null,
        phone_number: null,
        web3_wallet: null,
        external_account_strategy: null,
        external_account: null,
        has_password: false,
        unsafe_metadata: {},
        created_session_id: null,
        created_user_id: null,
        abandon_at: null,
        legal_accepted_at: null,
        locale: null,
        verifications: null,
        protect_check: {
          status: 'pending',
          token: 'test-token',
          sdk_url: 'https://example.com/sdk.js',
          expires_at: 1700000000000,
          ui_hints: {},
        },
      });

      const snapshot = signUp.__internal_toSnapshot();
      expect(snapshot.protect_check).toEqual({
        status: 'pending',
        token: 'test-token',
        sdk_url: 'https://example.com/sdk.js',
        expires_at: 1700000000000,
        ui_hints: {},
      });

      // Re-create from snapshot
      const signUp2 = new SignUp(snapshot);
      expect(signUp2.protectCheck?.token).toBe('test-token');
    });

    it('calls _basePatch with correct params for submitProtectCheck', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        client: null,
        response: {
          id: 'signup_123',
          object: 'sign_up',
          status: 'complete',
          required_fields: [],
          optional_fields: [],
          missing_fields: [],
          unverified_fields: [],
          verifications: null,
          protect_check: null,
          created_session_id: 'sess_123',
          created_user_id: 'user_123',
        },
      });
      BaseResource._fetch = mockFetch;

      const signUp = new SignUp({
        id: 'signup_123',
        object: 'sign_up',
        status: 'missing_requirements',
        required_fields: [],
        optional_fields: [],
        missing_fields: ['protect_check'],
        unverified_fields: [],
        username: null,
        first_name: null,
        last_name: null,
        email_address: null,
        phone_number: null,
        web3_wallet: null,
        external_account_strategy: null,
        external_account: null,
        has_password: false,
        unsafe_metadata: {},
        created_session_id: null,
        created_user_id: null,
        abandon_at: null,
        legal_accepted_at: null,
        locale: null,
        verifications: null,
        protect_check: {
          status: 'pending',
          token: 'challenge-token',
          sdk_url: 'https://example.com/sdk.js',
          expires_at: 1700000000000,
          ui_hints: {},
        },
      });

      const result = await signUp.submitProtectCheck({ proofToken: 'proof-abc' });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: '/client/sign_ups/signup_123/protect_check',
          body: { proof_token: 'proof-abc' },
        }),
      );
      expect(result.status).toBe('complete');
      expect(result.protectCheck).toBeNull();
    });
  });
});

describe('SignUp protect_check gate', () => {
  let previousClerk: any;

  beforeEach(() => {
    previousClerk = SignUp.clerk;
    SignUp.clerk = { __internal_environment: { displayConfig: { captchaOauthBypass: [] } } } as any;
    vi.spyOn(ProtectCheckGate.prototype, 'resolve').mockResolvedValue(undefined);
    BaseResource._fetch = vi.fn().mockResolvedValue({
      client: null,
      response: {
        id: 'signup_123',
        status: 'needs_protect_check',
        protect_check: { status: 'pending', token: 'challenge-token', sdk_url: 'https://protect.example.com/sdk.js' },
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SignUp.clerk = previousClerk;
  });

  it('hands the resource to the gate after a Future call', async () => {
    const signUp = new SignUp();

    await signUp.__internal_future.create({ emailAddress: 'user@example.com' });

    expect(ProtectCheckGate.prototype.resolve).toHaveBeenCalledWith(SignUp.clerk, signUp, undefined);
  });

  it('returns a classic call with the gate still pending', async () => {
    const signUp = new SignUp();

    await signUp.create({ emailAddress: 'user@example.com' });

    expect(signUp.protectCheck?.token).toBe('challenge-token');
    expect(ProtectCheckGate.prototype.resolve).not.toHaveBeenCalled();
  });

  describe('Future sso', () => {
    let windowNavigate: ReturnType<typeof vi.fn>;

    const handOff = (url: string) => ({ status: 'unverified', external_verification_redirect_url: url });
    const challenged = (externalAccount: ReturnType<typeof handOff> | null = null) => ({
      client: null,
      response: {
        id: 'signup_123',
        status: 'missing_requirements',
        verifications: { external_account: externalAccount },
        protect_check: { status: 'pending', token: 'challenge-token', sdk_url: 'https://protect.example.com/sdk.js' },
      },
    });
    const cleared = (externalAccount: ReturnType<typeof handOff>) => ({
      client: null,
      response: {
        id: 'signup_123',
        status: 'missing_requirements',
        verifications: { external_account: externalAccount },
      },
    });

    beforeEach(() => {
      vi.stubGlobal('window', { location: { origin: 'https://example.com', href: 'https://example.com/sign-up' } });
      windowNavigate = vi.fn();
      SignUp.clerk = {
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

      const signUp = new SignUp();
      const { error } = await signUp.__internal_future.sso({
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

      const signUp = new SignUp();
      const { error } = await signUp.__internal_future.sso({
        strategy: 'oauth_google',
        redirectUrl: 'https://example.com/protected',
        redirectCallbackUrl: 'https://example.com/sso-callback',
      });

      expect(error).toBeNull();
      expect(resolve).toHaveBeenCalledTimes(1);
      expect(resolve.mock.calls[0][1]).toBe(signUp);
      expect(windowNavigate).toHaveBeenCalledWith(new URL('https://accounts.google.example/auth'));
      expect(resolve.mock.invocationCallOrder[0]).toBeLessThan(windowNavigate.mock.invocationCallOrder[0]);
    });

    it('runs a challenge that is waiting when the popup returns', async () => {
      const popup = { location: { href: '' } } as Window;
      BaseResource._fetch = vi
        .fn()
        .mockResolvedValueOnce(cleared(handOff('https://accounts.google.example/auth')))
        .mockResolvedValueOnce(challenged());
      vi.mocked(_futureAuthenticateWithPopup).mockResolvedValue(undefined);

      const signUp = new SignUp();
      const { error } = await signUp.__internal_future.sso({
        strategy: 'oauth_google',
        redirectUrl: 'https://example.com/protected',
        redirectCallbackUrl: 'https://example.com/sso-callback',
        popup,
      });

      expect(error).toBeNull();
      expect(_futureAuthenticateWithPopup).toHaveBeenCalledTimes(1);
      expect(ProtectCheckGate.prototype.resolve).toHaveBeenCalledTimes(1);
      expect(vi.mocked(ProtectCheckGate.prototype.resolve).mock.calls[0][1]).toBe(signUp);
      expect(vi.mocked(_futureAuthenticateWithPopup).mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(ProtectCheckGate.prototype.resolve).mock.invocationCallOrder[0],
      );
    });
  });
});

describe('SignUp Slack workspace hint requests', () => {
  const fetchMock = vi.fn();
  const response = {
    id: 'signup_slack',
    status: 'missing_requirements',
    verifications: {
      external_account: {
        status: 'unverified',
        external_verification_redirect_url: 'https://slack.com/openid/connect/authorize',
      },
    },
  };
  let previousFetch: typeof BaseResource._fetch;
  let previousBaseClerk: typeof BaseResource.clerk;
  let previousClerk: typeof SignUp.clerk;
  const fields = (index = 0) => new URLSearchParams(fetchMock.mock.calls[index][1].body);

  beforeEach(() => {
    previousFetch = BaseResource._fetch;
    previousBaseClerk = BaseResource.clerk;
    previousClerk = SignUp.clerk;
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
    vi.spyOn(environment, 'reload').mockResolvedValue(environment);
    BaseResource.clerk = SignUp.clerk = clerk;
    vi.spyOn(ProtectCheckGate.prototype, 'resolve').mockResolvedValue(undefined);
  });

  afterEach(() => {
    BaseResource._fetch = previousFetch;
    BaseResource.clerk = previousBaseClerk;
    SignUp.clerk = previousClerk;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(['create', 'update', 'prepareVerification'] as const)(
    'serializes per-attempt hints through low-level %s',
    async method => {
      const signUp = new SignUp();
      if (method !== 'create') {
        signUp.id = 'signup_slack';
      }
      for (const slackTeamIdHint of ['T123ABC', 'T456DEF', '', undefined]) {
        await signUp[method]({ strategy: 'oauth_slack', redirectUrl: 'https://example.com/callback', slackTeamIdHint });
      }
      expect(fetchMock).toHaveBeenCalledTimes(4);
      expect([0, 1, 2, 3].map(index => fields(index).get('slack_team_id_hint'))).toEqual([
        'T123ABC',
        'T456DEF',
        '',
        null,
      ]);
      expect(fetchMock.mock.calls.every((_, index) => !fields(index).has('slackTeamIdHint'))).toBe(true);
      const expectedPath =
        method === 'create'
          ? '/v1/client/sign_ups'
          : method === 'update'
            ? '/v1/client/sign_ups/signup_slack'
            : '/v1/client/sign_ups/signup_slack/prepare_verification';
      expect(fetchMock.mock.calls.every(([url]) => url.pathname === expectedPath)).toBe(true);
    },
  );

  it.each([
    { popup: false, continueSignUp: false },
    { popup: true, continueSignUp: false },
    { popup: false, continueSignUp: true },
    { popup: true, continueSignUp: true },
  ])('forwards a legacy authentication hint with %j', async ({ popup, continueSignUp }) => {
    const signUp = new SignUp();
    if (continueSignUp) {
      signUp.id = 'signup_existing';
    }
    const params = {
      strategy: 'oauth_slack' as const,
      redirectUrl: 'https://example.com/callback',
      redirectUrlComplete: 'https://example.com/dashboard',
      slackTeamIdHint: 'T123ABC',
      continueSignUp,
    };
    if (popup) {
      await signUp.authenticateWithPopup({ ...params, popup: { location: { href: '' } } as Window });
    } else {
      await signUp.authenticateWithRedirect(params);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fields().get('slack_team_id_hint')).toBe('T123ABC');
    expect(fetchMock.mock.calls[0][0].pathname).toBe(
      continueSignUp ? '/v1/client/sign_ups/signup_existing' : '/v1/client/sign_ups',
    );
    expect(fetchMock.mock.calls[0][0].searchParams.get('_method')).toBe(continueSignUp ? 'PATCH' : null);
  });

  it('forwards unified create and update hints without retaining the previous workspace', async () => {
    const signUp = new SignUp();
    for (const slackTeamIdHint of ['T123ABC', 'T456DEF', undefined]) {
      const { error } = await signUp.__internal_future.sso({
        strategy: 'oauth_slack',
        redirectUrl: 'https://example.com/dashboard',
        redirectCallbackUrl: 'https://example.com/callback',
        slackTeamIdHint,
      });
      expect(error).toBeNull();
    }
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect([0, 1, 2].map(index => fields(index).get('slack_team_id_hint'))).toEqual(['T123ABC', 'T456DEF', null]);
    expect(fetchMock.mock.calls.map(([url]) => url.pathname)).toEqual([
      '/v1/client/sign_ups',
      '/v1/client/sign_ups/signup_slack',
      '/v1/client/sign_ups/signup_slack',
    ]);
    expect(fetchMock.mock.calls.map(([url]) => url.searchParams.get('_method'))).toEqual([null, 'PATCH', 'PATCH']);
  });

  it('forwards a unified popup hint to the create request', async () => {
    const popup = { location: { href: '' } } as Window;
    vi.mocked(_futureAuthenticateWithPopup).mockResolvedValue(undefined);
    const { error } = await new SignUp().__internal_future.sso({
      strategy: 'oauth_slack',
      redirectUrl: 'https://example.com/dashboard',
      redirectCallbackUrl: 'https://example.com/callback',
      slackTeamIdHint: 'T123ABC',
      popup,
    });
    expect(error).toBeNull();
    expect(fields().get('slack_team_id_hint')).toBe('T123ABC');
    expect(_futureAuthenticateWithPopup).toHaveBeenCalledWith(SignUp.clerk, expect.objectContaining({ popup }));
  });

  it.each(['oauth_google', 'enterprise_sso'])('forwards incompatible unified %s hints', async strategy => {
    const { error } = await new SignUp().__internal_future.sso({
      strategy,
      redirectUrl: 'https://example.com/dashboard',
      redirectCallbackUrl: 'https://example.com/callback',
      slackTeamIdHint: 'T123ABC',
    });
    expect(error).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fields().get('strategy')).toBe(strategy);
    expect(fields().get('slack_team_id_hint')).toBe('T123ABC');
  });

  it('preserves a unified hint when an environment change requires a retry', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      headers: new Headers(),
      json: () => Promise.resolve({ errors: [{ code: 'captcha_invalid', message: 'Invalid captcha' }] }),
    });
    const { error } = await new SignUp().__internal_future.sso({
      strategy: 'oauth_slack',
      redirectUrl: 'https://example.com/dashboard',
      redirectCallbackUrl: 'https://example.com/callback',
      slackTeamIdHint: 'T123ABC',
    });
    expect(error).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fields(0).get('slack_team_id_hint')).toBe('T123ABC');
    expect(fields(1).get('slack_team_id_hint')).toBe('T123ABC');
    expect(SignUp.clerk.__internal_environment?.reload).toHaveBeenCalledTimes(1);
  });
});
