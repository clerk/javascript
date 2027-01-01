import { ClerkAPIResponseError, ClerkRuntimeError, ClerkWebAuthnError } from '@clerk/shared/error';
import { CAPTCHA_ELEMENT_ID } from '@clerk/shared/internal/clerk-js/constants';
import { OAUTH_PROVIDERS } from '@clerk/shared/oauth';
import type { SignInResource } from '@clerk/shared/types';
import { waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { simulateCaptchaInteractive, simulateCaptchaResolved } from '@/test/captcha';
import { bindCreateFixtures } from '@/test/create-fixtures';
import { fireEvent, mockWebAuthn, render, screen } from '@/test/utils';
import { CardStateProvider } from '@/ui/elements/contexts';

import { OptionsProvider } from '../../../contexts';
import { AppearanceProvider } from '../../../customizables';
import { SIGN_IN_RESET_PASSWORD_INTENT_PARAM } from '../shared';
import { SignInStart } from '../SignInStart';

const { createFixtures } = bindCreateFixtures('SignIn');

describe('SignInStart', () => {
  const originalGetComputedStyle = window.getComputedStyle;
  const originalLocation = window.location;
  const originalHistory = window.history;
  const mockGetComputedStyle = vi.fn();

  beforeEach(() => {
    // Mock window.getComputedStyle
    mockGetComputedStyle.mockReset();
    mockGetComputedStyle.mockReturnValue({
      animationName: '',
      pointerEvents: 'auto',
      getPropertyValue: vi.fn().mockReturnValue(''),
    });
    Object.defineProperty(window, 'getComputedStyle', {
      value: mockGetComputedStyle,
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    // Restore patched globals
    Object.defineProperty(window, 'getComputedStyle', {
      value: originalGetComputedStyle,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(window, 'location', {
      value: originalLocation,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(window, 'history', {
      value: originalHistory,
      writable: true,
      configurable: true,
    });
  });

  it('renders the component', async () => {
    const { wrapper } = await createFixtures(f => {
      f.withEmailAddress();
      f.withSupportEmail();
    });
    render(<SignInStart />, { wrapper });
    screen.getAllByText(/sign in to .*/i);
  });

  describe('Login Methods', () => {
    it('enables login with email address', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withEmailAddress();
      });

      render(<SignInStart />, { wrapper });
      screen.getByText(/email address/i);
    });

    it('sets autocomplete=email on an email-only identifier field', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withEmailAddress();
      });

      render(<SignInStart />, { wrapper });
      expect(screen.getByRole('textbox', { name: /email address/i })).toHaveAttribute('autocomplete', 'email');
    });

    it('sets autocomplete=username when email and username are both enabled', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withEmailAddress();
        f.withUsername();
      });

      render(<SignInStart />, { wrapper });
      expect(screen.getByRole('textbox', { name: /email address or username/i })).toHaveAttribute(
        'autocomplete',
        'username',
      );
    });

    it('sets autocomplete=tel on a phone identifier field', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withPhoneNumber();
      });

      render(<SignInStart />, { wrapper });
      expect(screen.getByRole('textbox', { name: /phone number/i })).toHaveAttribute('autocomplete', 'tel');
    });

    it('enables login with username', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withUsername();
      });

      render(<SignInStart />, { wrapper });
      expect(screen.getByRole('textbox', { name: /username/i })).toHaveAttribute('autocomplete', 'username');
    });

    it('enables login with phone number', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withPhoneNumber();
      });
      render(<SignInStart />, { wrapper });
      screen.getByText('Phone number');
    });

    it('enables login with all three (email address, phone number, username)', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withPhoneNumber();
        f.withUsername();
        f.withEmailAddress();
      });
      render(<SignInStart />, { wrapper });
      screen.getByText(/email address or username/i);
    });

    it('passkeys shall not interfere with dynamic field when email address and phone number is enabled', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withPhoneNumber();
        f.withEmailAddress();
        f.withPasskey();
      });
      const { userEvent } = render(<SignInStart />, { wrapper });
      screen.getByText(/email address/i);
      await userEvent.click(screen.getByText(/use phone/i));
      screen.getByText(/phone number/i);
      await userEvent.click(screen.getByText(/use email/i));
      screen.getByText(/email address/i);
    });

    mockWebAuthn(() => {
      it('enables login with passkey via dedicated button', async () => {
        const { wrapper } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPasskey();
          f.withPasskeySettings({
            allow_autofill: false,
            show_sign_in_button: true,
          });
        });
        render(<SignInStart />, { wrapper });
        screen.getByText('Use passkey instead');
      });

      it('enables login with passkey via autofill', async () => {
        const { wrapper, fixtures } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPasskey();
          f.withPasskeySettings({
            allow_autofill: true,
            show_sign_in_button: false,
          });
        });

        fixtures.signIn.authenticateWithPasskey.mockResolvedValue({
          status: 'complete',
        } as SignInResource);
        render(<SignInStart />, { wrapper });
        expect(screen.queryByText('Use passkey instead')).not.toBeInTheDocument();

        await waitFor(() => {
          expect(fixtures.signIn.authenticateWithPasskey).toHaveBeenCalledWith({
            flow: 'autofill',
          });
        });
        expect(screen.getByRole('textbox', { name: /email address/i })).toHaveAttribute(
          'autocomplete',
          'email webauthn',
        );
      });

      it('does not display related-origin errors from passkey autofill', async () => {
        const { wrapper, fixtures } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPasskey();
          f.withPasskeySettings({
            allow_autofill: true,
            show_sign_in_button: true,
          });
        });

        fixtures.signIn.authenticateWithPasskey.mockRejectedValue(
          new ClerkWebAuthnError('The operation is insecure.', {
            code: 'passkey_invalid_rpID_or_domain',
          }),
        );
        render(<SignInStart />, { wrapper });

        await waitFor(() => {
          expect(fixtures.signIn.authenticateWithPasskey).toHaveBeenCalledWith({
            flow: 'autofill',
          });
        });
        expect(screen.queryByText(/operation is insecure/i)).not.toBeInTheDocument();
        screen.getByText('Use passkey instead');
      });

      it('ChatGPTSIWC_PasskeyAutofill_SkippedWhileChatGPTAuthorizationRuns', async () => {
        window.sessionStorage.removeItem('__clerk_siwc_auto_start_at');
        const { wrapper, fixtures } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPasskey();
          f.withPasskeySettings({ allow_autofill: true, show_sign_in_button: false });
          f.withSocialProvider({ provider: 'chatgpt' });
        });
        fixtures.router.queryParams = {
          target_flow: 'chatgpt_siwc',
          redirect_url:
            'https://clerk.abcef.12345.prod.lclclerk.com/v1/oauth/authorize/continue?target_flow=chatgpt_siwc&client_id=client&state=state&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fcallback&code_challenge=challenge&code_challenge_method=S256',
        } as any;
        fixtures.signIn.create.mockResolvedValueOnce({ status: 'needs_identifier' } as any);
        fixtures.signIn.authenticateWithRedirect.mockResolvedValue(undefined as any);

        render(<SignInStart />, { wrapper });

        // The ChatGPT preflight owns the sign-in attempt, so no autofill assertion races it.
        await waitFor(() => {
          expect(fixtures.signIn.authenticateWithRedirect).toHaveBeenCalledWith(
            expect.objectContaining({ strategy: 'oauth_chatgpt' }),
          );
        });
        expect(fixtures.signIn.authenticateWithPasskey).not.toHaveBeenCalled();
        window.sessionStorage.removeItem('__clerk_siwc_auto_start_at');
      });

      it('skips autofill when the host reports no autofill support', async () => {
        const { wrapper, fixtures } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPasskey();
          f.withPasskeySettings({
            allow_autofill: true,
            show_sign_in_button: false,
          });
        });

        const isAutoFillSupported = vi.fn(() => Promise.resolve(false));
        // @ts-expect-error - This is not a public API
        fixtures.clerk.__internal_isWebAuthnAutofillSupported = isAutoFillSupported;
        render(<SignInStart />, { wrapper });

        await waitFor(() => {
          expect(isAutoFillSupported).toHaveBeenCalled();
        });
        expect(fixtures.signIn.authenticateWithPasskey).not.toHaveBeenCalled();
      });

      it('hides the passkey action when the host reports no WebAuthn support', async () => {
        const { wrapper, fixtures } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPasskey();
          f.withPasskeySettings({
            allow_autofill: false,
            show_sign_in_button: true,
          });
        });

        // @ts-expect-error - This is not a public API
        fixtures.clerk.__internal_isWebAuthnSupported = () => false;
        render(<SignInStart />, { wrapper });

        expect(screen.queryByText('Use passkey instead')).not.toBeInTheDocument();
      });
    });

    describe('with a host-provided WebAuthn implementation', () => {
      it('starts autofill when the host reports support', async () => {
        const { wrapper, fixtures } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPasskey();
          f.withPasskeySettings({
            allow_autofill: true,
            show_sign_in_button: false,
          });
        });

        // @ts-expect-error - This is not a public API
        fixtures.clerk.__internal_isWebAuthnAutofillSupported = () => Promise.resolve(true);
        fixtures.signIn.authenticateWithPasskey.mockResolvedValue({
          status: 'complete',
        } as SignInResource);
        render(<SignInStart />, { wrapper });

        await waitFor(() => {
          expect(fixtures.signIn.authenticateWithPasskey).toHaveBeenCalledWith({
            flow: 'autofill',
          });
        });
      });

      it('shows the passkey action when the host reports support', async () => {
        const { wrapper, fixtures } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPasskey();
          f.withPasskeySettings({
            allow_autofill: false,
            show_sign_in_button: true,
          });
        });

        // @ts-expect-error - This is not a public API
        fixtures.clerk.__internal_isWebAuthnSupported = () => true;
        render(<SignInStart />, { wrapper });

        screen.getByText('Use passkey instead');
      });
    });
  });

  describe('Restricted mode', () => {
    it('"Don\'t have an account?" text should not be presented', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withEmailAddress();
        f.withRestrictedMode();
      });
      render(<SignInStart />, { wrapper });
      expect(screen.queryByText(/Don’t have an account/i)).not.toBeInTheDocument();
    });

    it('"Don\'t have an account?" text should be visible', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });
      render(<SignInStart />, { wrapper });

      const signUpLink = screen.getByText(/Don’t have an account/i).nextElementSibling;
      expect(signUpLink?.textContent).toBe('Sign up');
      expect(signUpLink?.tagName.toUpperCase()).toBe('A');
      expect(signUpLink?.getAttribute('href')).toMatch(fixtures.environment.displayConfig.signUpUrl);
    });
  });

  describe('Waitlist mode', () => {
    it('shows the waitlist message', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withEmailAddress();
        f.withWaitlistMode();
      });
      render(<SignInStart />, { wrapper });
      screen.getByText('Join waitlist');
    });
  });

  describe('Social OAuth', () => {
    it.each(OAUTH_PROVIDERS)('shows the "Continue with $name" social OAuth button', async ({ provider, name }) => {
      const { wrapper } = await createFixtures(f => {
        f.withSocialProvider({ provider });
      });

      render(<SignInStart />, { wrapper });

      const socialOAuth = screen.getByText(`Continue with ${name}`);
      expect(socialOAuth).toBeDefined();
    });

    it('shows the "Join with $name" social OAuth button', async () => {
      const providers = OAUTH_PROVIDERS.filter(({ provider }) => provider !== 'linkedin_oidc');
      const { wrapper: Wrapper } = await createFixtures(f => {
        providers.forEach(({ provider }) => {
          f.withSocialProvider({ provider });
        });
      });

      const wrapperBefore = ({ children }: { children: React.ReactNode }) => (
        <Wrapper>
          <AppearanceProvider
            appearanceKey={'signIn'}
            appearance={{
              options: {
                socialButtonsVariant: 'blockButton',
              },
            }}
          >
            <OptionsProvider
              value={{
                localization: {
                  socialButtonsBlockButtonManyInView: 'Join with {{provider}}',
                },
              }}
            >
              {children}
            </OptionsProvider>
          </AppearanceProvider>
        </Wrapper>
      );

      render(<SignInStart />, { wrapper: wrapperBefore });

      providers.forEach(providerData => {
        screen.getByText(`Join with ${providerData.name}`);
      });
    });

    it('uses the "cl-socialButtonsIconButton__SOCIALOAUTHNAME" classname when rendering the social button icon only', async () => {
      const { wrapper } = await createFixtures(f => {
        OAUTH_PROVIDERS.forEach(({ provider }) => {
          f.withSocialProvider({ provider });
        });
      });

      const { container } = render(<SignInStart />, { wrapper });

      // target the css classname as this is public API
      OAUTH_PROVIDERS.forEach(providerData => {
        const icon = container.getElementsByClassName(`cl-socialButtonsIconButton__${providerData.provider}`);
        expect(icon.length).toEqual(1);
      });
    });

    it('redirects user when session_exists error is returned during OAuth sign-in', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withSocialProvider({ provider: 'google' });
      });

      const sessionExistsError = new ClerkAPIResponseError('Error', {
        data: [
          {
            code: 'session_exists',
            long_message: 'A session already exists',
            message: 'Session exists',
          },
        ],
        status: 422,
      });

      fixtures.clerk.client.lastActiveSessionId = 'sess_123';
      fixtures.signIn.authenticateWithRedirect.mockRejectedValueOnce(sessionExistsError);

      const { userEvent } = render(<SignInStart />, { wrapper });

      const googleButton = screen.getByText('Continue with Google');
      await userEvent.click(googleButton);

      await waitFor(() => {
        expect(fixtures.clerk.setActive).toHaveBeenCalledWith({
          session: 'sess_123',
          navigate: expect.any(Function),
        });
      });
    });

    it('explains a challenge the social button cannot run, instead of showing the raw error', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withSocialProvider({ provider: 'google' });
      });
      fixtures.signIn.authenticateWithRedirect.mockRejectedValueOnce(
        new ClerkRuntimeError('A verification challenge must be completed before this sign-in can continue.', {
          code: 'protect_check_required',
        }),
      );

      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.click(screen.getByText('Continue with Google'));

      expect(await screen.findByText(/needs an extra verification step/i)).toBeInTheDocument();
      expect(screen.queryByText(/code="protect_check_required"/)).not.toBeInTheDocument();
    });
  });

  describe('navigation', () => {
    it('calls create on clicking Continue button', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });
      fixtures.signIn.create.mockReturnValueOnce(Promise.resolve({ status: 'needs_first_factor' } as SignInResource));
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.create).toHaveBeenCalled();
    });

    mockWebAuthn(() => {
      it('calls authenticateWithPasskey on clicking Passkey button', async () => {
        const { wrapper, fixtures } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPasskey();
          f.withPasskeySettings({
            show_sign_in_button: true,
          });
        });
        fixtures.signIn.authenticateWithPasskey.mockResolvedValue({
          status: 'complete',
        } as SignInResource);
        const { userEvent } = render(<SignInStart />, { wrapper });
        await userEvent.click(screen.getByText('Use passkey instead'));
        expect(fixtures.signIn.authenticateWithPasskey).toHaveBeenCalledWith({
          flow: 'discoverable',
        });
      });

      it('resumes the existing session when passkey sign-in returns session_exists', async () => {
        const { wrapper, fixtures } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPasskey();
          f.withPasskeySettings({
            show_sign_in_button: true,
          });
        });
        fixtures.clerk.client.lastActiveSessionId = 'sess_123';
        fixtures.signIn.authenticateWithPasskey.mockRejectedValueOnce(
          new ClerkAPIResponseError('Error', {
            data: [
              {
                code: 'session_exists',
                long_message: "You're already signed in.",
                message: 'Session exists',
              },
            ],
            status: 422,
          }),
        );
        const { userEvent } = render(<SignInStart />, { wrapper });
        await userEvent.click(screen.getByText('Use passkey instead'));
        await waitFor(() => {
          expect(fixtures.clerk.setActive).toHaveBeenCalledWith({
            session: 'sess_123',
            navigate: expect.any(Function),
          });
        });
        expect(screen.queryByText("You're already signed in.")).not.toBeInTheDocument();
      });
    });

    it('navigates to /factor-one page when user clicks on Continue button and create needs a first factor', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });
      fixtures.signIn.create.mockReturnValueOnce(Promise.resolve({ status: 'needs_first_factor' } as SignInResource));
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.create).toHaveBeenCalled();
      expect(fixtures.router.navigate).toHaveBeenCalledWith('factor-one');
    });

    it('navigates to /factor-two page when user clicks on Continue button and create needs a second factor', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });
      fixtures.signIn.create.mockReturnValueOnce(Promise.resolve({ status: 'needs_second_factor' } as SignInResource));
      const { userEvent } = render(<SignInStart />, { wrapper });
      expect(screen.getByText('Continue')).toBeInTheDocument();
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.create).toHaveBeenCalled();
      expect(fixtures.router.navigate).toHaveBeenCalledWith('factor-two');
    });
  });

  describe('Enterprise SSO', () => {
    it('continues with ChatGPT when the optional login hint cannot identify a Clerk user', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
        f.withSocialProvider({ provider: 'chatgpt' });
      });
      fixtures.router.queryParams = {
        target_flow: 'chatgpt_siwc',
        redirect_url:
          'https://clerk.abcef.12345.prod.lclclerk.com/v1/oauth/authorize/continue?target_flow=chatgpt_siwc&client_id=client&state=state&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fcallback&code_challenge=challenge&code_challenge_method=S256',
        login_hint: 'new-user@example.com',
      } as any;
      fixtures.signIn.create.mockRejectedValueOnce(
        new ClerkAPIResponseError('Error', {
          data: [
            {
              code: 'form_identifier_not_found',
              long_message: '',
              message: 'Identifier not found',
              meta: { param_name: 'identifier' },
            },
          ],
          status: 422,
        }),
      );
      fixtures.signIn.authenticateWithRedirect.mockResolvedValue(undefined as any);

      render(<SignInStart />, { wrapper });

      await waitFor(() => {
        expect(fixtures.signIn.authenticateWithRedirect).toHaveBeenCalledWith(
          expect.objectContaining({ strategy: 'oauth_chatgpt', oidcLoginHint: 'new-user@example.com' }),
        );
      });
      window.sessionStorage.removeItem('__clerk_siwc_auto_start_at');
    });

    it('drops a malformed optional login hint before starting ChatGPT sign-in', async () => {
      window.sessionStorage.removeItem('__clerk_siwc_auto_start_at');
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
        f.withSocialProvider({ provider: 'chatgpt' });
      });
      fixtures.router.queryParams = {
        target_flow: 'chatgpt_siwc',
        redirect_url:
          'https://clerk.abcef.12345.prod.lclclerk.com/v1/oauth/authorize/continue?target_flow=chatgpt_siwc&client_id=client&state=state&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fcallback&code_challenge=challenge&code_challenge_method=S256',
        login_hint: 'not an address',
      } as any;
      fixtures.signIn.create.mockRejectedValueOnce(
        new ClerkAPIResponseError('Error', {
          data: [
            {
              code: 'form_param_format_invalid',
              long_message: '',
              message: 'Invalid format',
              meta: { param_name: 'identifier' },
            },
          ],
          status: 422,
        }),
      );
      fixtures.signIn.authenticateWithRedirect.mockResolvedValue(undefined as any);

      render(<SignInStart />, { wrapper });

      await waitFor(() => {
        expect(fixtures.signIn.authenticateWithRedirect).toHaveBeenCalledWith(
          expect.objectContaining({ strategy: 'oauth_chatgpt' }),
        );
      });
      expect(fixtures.signIn.authenticateWithRedirect).not.toHaveBeenCalledWith(
        expect.objectContaining({ oidcLoginHint: 'not an address' }),
      );
    }, 15000);

    it('does not automatically restart ChatGPT sign-in after returning to the page', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
        f.withSocialProvider({ provider: 'chatgpt' });
      });
      fixtures.router.queryParams = {
        target_flow: 'chatgpt_siwc',
        redirect_url:
          'https://clerk.abcef.12345.prod.lclclerk.com/v1/oauth/authorize/continue?target_flow=chatgpt_siwc&client_id=client&state=state&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fcallback&code_challenge=challenge&code_challenge_method=S256',
      } as any;
      window.sessionStorage.setItem(
        '__clerk_siwc_auto_start_at',
        JSON.stringify({ href: window.location.href, startedAt: Date.now() }),
      );

      try {
        render(<SignInStart />, { wrapper });
        await waitFor(() => expect(screen.getByText('Continue')).toBeInTheDocument());
        expect(fixtures.signIn.create).not.toHaveBeenCalled();
        expect(fixtures.signIn.authenticateWithRedirect).not.toHaveBeenCalled();
      } finally {
        window.sessionStorage.removeItem('__clerk_siwc_auto_start_at');
      }
    });

    it('ChatGPTSIWC_ProviderDenied_ShowsErrorWithoutRestartingChatGPT', async () => {
      window.sessionStorage.removeItem('__clerk_siwc_auto_start_at');
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
        f.withSocialProvider({ provider: 'chatgpt' });
      });
      fixtures.router.queryParams = {
        target_flow: 'chatgpt_siwc',
        redirect_url:
          'https://clerk.abcef.12345.prod.lclclerk.com/v1/oauth/authorize/continue?target_flow=chatgpt_siwc&client_id=client&state=state&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fcallback&code_challenge=challenge&code_challenge_method=S256',
      } as any;
      // GIVEN the user denied at OpenAI, so sign-in comes back with the provider's error
      fixtures.signIn.firstFactorVerification.status = 'unverified';
      fixtures.signIn.firstFactorVerification.strategy = 'oauth_chatgpt';
      fixtures.signIn.firstFactorVerification.error = {
        code: 'oauth_access_denied',
        message: 'Access denied',
        longMessage: 'Access denied',
      };
      // Resetting the attempt replaces the client's sign-in with one that has no error, which is
      // what re-ran the ChatGPT preflight before.
      fixtures.signIn.create.mockImplementationOnce(() => {
        fixtures.clerk.client.signIn = {
          ...fixtures.signIn,
          firstFactorVerification: { ...fixtures.signIn.firstFactorVerification, error: null },
        } as any;
        return Promise.resolve(fixtures.clerk.client.signIn);
      });

      render(<SignInStart />, { wrapper });

      // THEN the denial is shown and only the reset ran; ChatGPT waits for the user to retry
      await waitFor(() => expect(screen.getByText('You did not grant access to your account.')).toBeInTheDocument());
      await waitFor(() => expect(fixtures.signIn.create).toHaveBeenCalledWith({}));
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(fixtures.signIn.create).toHaveBeenCalledTimes(1);
      expect(fixtures.signIn.authenticateWithRedirect).not.toHaveBeenCalled();
    });

    it('hands the ChatGPT plugin flow to required enterprise SSO before OAuth', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
        f.withSocialProvider({ provider: 'chatgpt' });
      });
      fixtures.router.queryParams = {
        target_flow: 'chatgpt_siwc',
        redirect_url:
          'https://clerk.abcef.12345.prod.lclclerk.com/v1/oauth/authorize/continue?target_flow=chatgpt_siwc&client_id=client&state=state&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fcallback&code_challenge=challenge&code_challenge_method=S256',
        email_address: 'hello@enterprise.example',
        __clerk_siwc_prompt_login: 'true',
        __clerk_siwc_prompt_select_account: 'true',
      } as any;
      fixtures.signIn.create.mockResolvedValueOnce({
        status: 'needs_first_factor',
        supportedFirstFactors: [{ strategy: 'enterprise_sso' }],
      } as unknown as SignInResource);

      render(<SignInStart />, { wrapper });

      await waitFor(() => {
        expect(fixtures.signIn.authenticateWithRedirect).toHaveBeenCalledWith(
          expect.objectContaining({ strategy: 'enterprise_sso', oidcPrompt: 'login select_account' }),
        );
      });
      expect(fixtures.signIn.authenticateWithRedirect).not.toHaveBeenCalledWith(
        expect.objectContaining({ strategy: 'oauth_chatgpt' }),
      );
    });

    it('ChatGPTSIWC_CraftedLink_ContinuationOnAnotherOrigin_DoesNotStartPluginFlow', async () => {
      window.sessionStorage.removeItem('__clerk_siwc_auto_start_at');
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
        f.withSocialProvider({ provider: 'chatgpt' });
      });
      // GIVEN a well-formed SIWC link whose continuation is not on this instance's Frontend API
      fixtures.router.queryParams = {
        target_flow: 'chatgpt_siwc',
        redirect_url:
          'https://evil.example/oauth/authorize/continue?target_flow=chatgpt_siwc&client_id=client&state=state&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fcallback&code_challenge=challenge&code_challenge_method=S256',
        login_hint: 'victim@example.com',
      } as any;

      render(<SignInStart />, { wrapper });

      // THEN sign-in renders normally without a preflight or a ChatGPT redirect
      await waitFor(() => expect(screen.getByText('Continue')).toBeInTheDocument());
      expect(fixtures.signIn.create).not.toHaveBeenCalled();
      expect(fixtures.signIn.authenticateWithRedirect).not.toHaveBeenCalled();
    });

    it('hands an unidentified plugin sign-in to enterprise SSO when the instance requires it', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withSocialProvider({ provider: 'chatgpt' });
      });
      fixtures.router.queryParams = {
        target_flow: 'chatgpt_siwc',
        redirect_url:
          'https://clerk.abcef.12345.prod.lclclerk.com/v1/oauth/authorize/continue?target_flow=chatgpt_siwc&client_id=client&state=state&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fcallback&code_challenge=challenge&code_challenge_method=S256',
      } as any;
      fixtures.signIn.create.mockResolvedValueOnce({
        status: 'needs_identifier',
        supportedFirstFactors: [{ strategy: 'enterprise_sso' }],
      } as unknown as SignInResource);

      render(<SignInStart />, { wrapper });

      await waitFor(() => {
        expect(fixtures.signIn.authenticateWithRedirect).toHaveBeenCalledWith(
          expect.objectContaining({ strategy: 'enterprise_sso' }),
        );
      });
      expect(fixtures.signIn.authenticateWithRedirect).not.toHaveBeenCalledWith(
        expect.objectContaining({ strategy: 'oauth_chatgpt' }),
      );
    });

    it('initiates a Enterprise SSO flow if enterprise_sso is listed as the only supported first factor', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });
      fixtures.signIn.create.mockReturnValueOnce(
        Promise.resolve({
          status: 'needs_first_factor',
          supportedFirstFactors: [{ strategy: 'enterprise_sso' }],
        } as unknown as SignInResource),
      );
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.create).toHaveBeenCalled();
      expect(fixtures.signIn.authenticateWithRedirect).toHaveBeenCalledWith({
        strategy: 'enterprise_sso',
        redirectUrl: 'http://localhost:3000/#/sso-callback',
        redirectUrlComplete: '/',
        continueSignIn: true,
      });
    });

    it('stops short of the redirect when the instance offers an SSO bypass', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });
      fixtures.signIn.create.mockReturnValueOnce(
        Promise.resolve({
          status: 'needs_first_factor',
          supportedFirstFactors: [{ strategy: 'enterprise_sso' }],
          ssoBypassFirstFactors: [
            { strategy: 'email_code', safeIdentifier: 'hello@clerk.com', emailAddressId: 'idn_hmac' },
          ],
        } as unknown as SignInResource),
      );
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.authenticateWithRedirect).not.toHaveBeenCalled();
      expect(fixtures.router.navigate).toHaveBeenCalledWith('factor-one');
    });

    it('routes to the challenge when preparing the hand-off raises one', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });
      fixtures.signIn.create.mockReturnValueOnce(
        Promise.resolve({
          status: 'needs_first_factor',
          supportedFirstFactors: [{ strategy: 'enterprise_sso' }],
        } as unknown as SignInResource),
      );
      // No redirect is issued: the sign-in comes back sitting on the challenge and the call throws.
      fixtures.signIn.authenticateWithRedirect.mockImplementationOnce(async () => {
        (fixtures.signIn as any).protectCheck = { status: 'pending', token: 'challenge-token-abc' };
        throw new ClerkRuntimeError('challenge required', { code: 'protect_check_required' });
      });
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.authenticateWithRedirect).toHaveBeenCalled();
      expect(fixtures.router.navigate).toHaveBeenCalledWith('protect-check');
    });

    it('does not route to the challenge for other hand-off errors', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });
      fixtures.signIn.create.mockReturnValueOnce(
        Promise.resolve({
          status: 'needs_first_factor',
          supportedFirstFactors: [{ strategy: 'enterprise_sso' }],
        } as unknown as SignInResource),
      );
      fixtures.signIn.authenticateWithRedirect.mockImplementationOnce(async () => {
        (fixtures.signIn as any).protectCheck = { status: 'pending', token: 'challenge-token-abc' };
        throw new ClerkRuntimeError('something else', { code: 'captcha_unavailable' });
      });
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.authenticateWithRedirect).toHaveBeenCalled();
      expect(fixtures.router.navigate).not.toHaveBeenCalledWith('protect-check');
    });
  });

  describe('Identifier switching', () => {
    it('shows the email label', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withEmailAddress();
        f.withSupportEmail();
      });
      render(<SignInStart />, { wrapper });
      screen.getByText(/email address/i);
    });

    it('shows the phone label', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withPhoneNumber();
        f.withSupportEmail();
      });
      render(<SignInStart />, { wrapper });
      screen.getByText(/phone number/i);
    });

    it('prioritizes phone over username', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withUsername();
        f.withPhoneNumber();
        f.withSupportEmail();
      });
      render(<SignInStart />, { wrapper });
      screen.getByText(/phone number/i);
    });

    it('shows the use phone action', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withEmailAddress();
        f.withUsername();
        f.withPhoneNumber();
        f.withSupportEmail();
      });
      render(<SignInStart />, { wrapper });
      screen.getByText(/use phone/i);
    });

    it('shows the use username action', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withUsername();
        f.withPhoneNumber();
        f.withSupportEmail();
      });
      render(<SignInStart />, { wrapper });
      screen.getByText(/use username/i);
    });

    it('shows the username action upon clicking on use phone', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withUsername();
        f.withPhoneNumber();
        f.withSupportEmail();
      });
      render(<SignInStart />, { wrapper });
      let button = screen.getByText(/use username/i);
      fireEvent.click(button);

      screen.getByText(/username/i);

      button = screen.getByText(/use phone/i);
      fireEvent.click(button);

      screen.getByText(/use username/i);
    });

    it('shows an input with type="tel" for the phone number', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withPhoneNumber();
        f.withSupportEmail();
      });
      render(<SignInStart />, { wrapper });

      expect(screen.getByRole('textbox', { name: /phone number/i })).toHaveAttribute('type', 'tel');
    });

    it('ignores paste events without clipboard data', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withPhoneNumber();
        f.withSupportEmail();
      });
      render(<SignInStart />, { wrapper });

      const input = screen.getByRole('textbox', { name: /phone number/i });

      expect(() => fireEvent.paste(input, { clipboardData: null })).not.toThrow();
    });
  });

  describe('initialValues', () => {
    it('prefills the emailAddress field with the correct initial value', async () => {
      const { wrapper, props } = await createFixtures(f => {
        f.withEmailAddress();
      });
      props.setProps({ initialValues: { emailAddress: 'foo@clerk.com' } });

      render(<SignInStart />, { wrapper });
      screen.getByDisplayValue(/foo@clerk.com/i);
    });

    it('prefills the phoneNumber field with the correct initial value', async () => {
      const { wrapper, props } = await createFixtures(f => {
        f.withPhoneNumber();
      });
      props.setProps({ initialValues: { phoneNumber: '+306911111111' } });

      render(<SignInStart />, { wrapper });
      screen.getByDisplayValue(/691 1111111/i);
    });

    it.each(['+306911111111', '6911111111'])(
      'shows an empty email field on the first click with %s prefilled',
      async phoneNumber => {
        const { wrapper, props } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPhoneNumber();
        });
        props.setProps({ initialValues: { phoneNumber } });

        render(<SignInStart />, { wrapper });
        fireEvent.click(screen.getByText(/use email/i));

        expect(screen.getByRole('textbox', { name: /email address/i })).toHaveValue('');
      },
    );

    it('prefills the username field with the correct initial value', async () => {
      const { wrapper, props } = await createFixtures(f => {
        f.withUsername();
      });

      props.setProps({ initialValues: { username: 'foo' } });
      render(<SignInStart />, { wrapper });
      screen.getByDisplayValue(/foo/i);
    });
  });

  describe('Forgot password on instant password field', () => {
    it('navigates to factor-one with reset intent when clicking Forgot password', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
        f.withPassword({ required: true });
      });
      fixtures.signIn.create.mockReturnValueOnce(Promise.resolve({ status: 'needs_first_factor' } as SignInResource));
      const { userEvent, container } = render(<SignInStart />, { wrapper });

      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      const instantPasswordField = container.querySelector('#password-field') as Element;
      fireEvent.change(instantPasswordField, { target: { value: 'some-password' } });

      await userEvent.click(screen.getByText(/Forgot password/i));

      await waitFor(() => {
        expect(fixtures.signIn.create).toHaveBeenCalledWith({
          identifier: 'hello@clerk.com',
        });
        expect(fixtures.router.navigate).toHaveBeenCalledWith('factor-one', {
          searchParams: new URLSearchParams({ [SIGN_IN_RESET_PASSWORD_INTENT_PARAM]: 'true' }),
        });
      });
    });

    it('does not call create when identifier is empty', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
        f.withPassword({ required: true });
      });
      const { userEvent, container } = render(<SignInStart />, { wrapper });

      const instantPasswordField = container.querySelector('#password-field') as Element;
      fireEvent.change(instantPasswordField, { target: { value: 'some-password' } });

      await userEvent.click(screen.getByText(/Forgot password/i));

      expect(fixtures.signIn.create).not.toHaveBeenCalled();
    });
  });

  describe('Submitting form via instant password autofill', () => {
    const ERROR_CODES = ['strategy_for_user_invalid', 'form_password_incorrect', 'form_password_pwned'];
    ERROR_CODES.forEach(code => {
      it(`calls sign in with identifier again with only the email if the api respondes with the error ${code}`, async () => {
        const { wrapper, fixtures } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPassword({ required: true });
        });

        const errJSON = {
          code,
          long_message: '',
          message: '',
          meta: { param_name: 'password' },
        };

        fixtures.signIn.create.mockRejectedValueOnce(
          new ClerkAPIResponseError('Error', {
            data: [errJSON],
            status: 422,
          }),
        );

        const { userEvent, container } = render(<SignInStart />, { wrapper });

        const emailField = screen.getByLabelText(/email address/i);
        await userEvent.type(emailField, 'hello@clerk.com');

        // We can't find the instantPasswordField in the screen so we must query it by id
        const instantPasswordField = container.querySelector('#password-field') as Element;
        expect(instantPasswordField).not.toBeNull();
        fireEvent.change(instantPasswordField, { target: { value: 'some-password' } });

        const form = container.querySelector('form') as Element;
        expect(instantPasswordField).not.toBeNull();
        fireEvent.submit(form);

        await waitFor(() => {
          expect(fixtures.signIn.create).toHaveBeenCalledWith({
            identifier: 'hello@clerk.com',
            password: 'some-password',
            strategy: 'password',
          });

          expect(fixtures.signIn.create).toHaveBeenCalledWith({
            identifier: 'hello@clerk.com',
          });
        });
      });
    });

    it('does not attempt password first factor on Enterprise SSO instances when user only supports email_code', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
        f.withPassword();
        f.withEnterpriseSso();
      });

      fixtures.signIn.create.mockResolvedValueOnce({
        status: 'needs_first_factor',
        supportedFirstFactors: [
          {
            strategy: 'email_code',
            emailAddressId: 'idn_123',
            safeIdentifier: 'hello@clerk.com',
          },
        ],
        attemptFirstFactor: fixtures.signIn.attemptFirstFactor,
      } as any);

      const { userEvent, container } = render(<SignInStart />, { wrapper });

      const emailField = screen.getByLabelText(/email address/i);
      await userEvent.type(emailField, 'hello@clerk.com');

      const instantPasswordField = container.querySelector('#password-field') as Element;
      expect(instantPasswordField).not.toBeNull();
      fireEvent.change(instantPasswordField, { target: { value: 'some-password' } });

      const form = container.querySelector('form') as Element;
      fireEvent.submit(form);

      await waitFor(() => {
        expect(fixtures.signIn.create).toHaveBeenCalledWith({
          identifier: 'hello@clerk.com',
        });
        expect(fixtures.router.navigate).toHaveBeenCalledWith('factor-one');
      });

      expect(fixtures.signIn.attemptFirstFactor).not.toHaveBeenCalled();
    });

    it('attempts password first factor on Enterprise SSO instances when user supports password', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
        f.withPassword();
        f.withEnterpriseSso();
      });

      fixtures.signIn.attemptFirstFactor.mockResolvedValueOnce({
        status: 'complete',
        createdSessionId: 'sess_123',
      } as any);
      fixtures.signIn.create.mockResolvedValueOnce({
        status: 'needs_first_factor',
        supportedFirstFactors: [
          {
            strategy: 'password',
          },
        ],
        attemptFirstFactor: fixtures.signIn.attemptFirstFactor,
      } as any);

      const { userEvent, container } = render(<SignInStart />, { wrapper });

      const emailField = screen.getByLabelText(/email address/i);
      await userEvent.type(emailField, 'hello@clerk.com');

      const instantPasswordField = container.querySelector('#password-field') as Element;
      expect(instantPasswordField).not.toBeNull();
      fireEvent.change(instantPasswordField, { target: { value: 'some-password' } });

      const form = container.querySelector('form') as Element;
      fireEvent.submit(form);

      await waitFor(() => {
        expect(fixtures.signIn.attemptFirstFactor).toHaveBeenCalledWith({
          strategy: 'password',
          password: 'some-password',
        });
      });
    });
  });

  describe('Instant password field a11y', () => {
    it('hides the empty instant password field from the a11y tree via aria-hidden', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withEmailAddress();
        f.withPassword({ required: true });
      });
      const { container } = render(<SignInStart />, { wrapper });

      const passwordField = container.querySelector('#password-field') as HTMLElement;
      expect(passwordField).not.toBeNull();
      expect(passwordField).toHaveAttribute('autocomplete', 'current-password');

      const row = passwordField.closest('[class*="formFieldRow"]') as HTMLElement;
      expect(row).toHaveAttribute('aria-hidden', 'true');
    });

    it('reveals the instant password field when the browser autofills it', async () => {
      // Simulate the browser's :autofill animation that the component polls for
      mockGetComputedStyle.mockReturnValue({
        animationName: 'onAutoFillStart',
        pointerEvents: 'auto',
        getPropertyValue: vi.fn().mockReturnValue(''),
      });

      const { wrapper } = await createFixtures(f => {
        f.withEmailAddress();
        f.withPassword({ required: true });
      });
      const { container } = render(<SignInStart />, { wrapper });

      const passwordField = container.querySelector('#password-field') as HTMLElement;
      const row = passwordField.closest('[class*="formFieldRow"]') as HTMLElement;

      // initially hidden from a11y tree until the autofill poll fires
      expect(row).toHaveAttribute('aria-hidden', 'true');

      await waitFor(
        () => {
          expect(row).not.toHaveAttribute('aria-hidden');
        },
        { timeout: 2000 },
      );
      // Forgot password action only renders once the field is shown
      screen.getByText(/Forgot password/i);
    });
  });

  describe('Session already exists error handling', () => {
    it('redirects user when session_exists error is returned during sign-in', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });

      const sessionExistsError = new ClerkAPIResponseError('Error', {
        data: [
          {
            code: 'session_exists',
            long_message: 'A session already exists',
            message: 'Session exists',
          },
        ],
        status: 422,
      });

      fixtures.clerk.client.lastActiveSessionId = 'sess_123';
      fixtures.signIn.create.mockRejectedValueOnce(sessionExistsError);

      const { userEvent } = render(<SignInStart />, { wrapper });

      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));

      await waitFor(() => {
        expect(fixtures.clerk.setActive).toHaveBeenCalledWith({
          session: 'sess_123',
          navigate: expect.any(Function),
        });
      });
    });

    it('calls navigate after setting session active on session_exists error', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });

      const sessionExistsError = new ClerkAPIResponseError('Error', {
        data: [
          {
            code: 'session_exists',
            long_message: 'A session already exists',
            message: 'Session exists',
          },
        ],
        status: 422,
      });

      fixtures.clerk.client.lastActiveSessionId = 'sess_123';
      fixtures.signIn.create.mockRejectedValueOnce(sessionExistsError);

      const mockSession = { id: 'sess_123' } as any;
      const mockDecorateUrl = (url: string) => url;
      (fixtures.clerk.setActive as any).mockImplementation(
        async ({
          navigate,
        }: {
          navigate: ({ session, decorateUrl }: { session: any; decorateUrl: (url: string) => string }) => Promise<void>;
        }) => {
          await navigate({ session: mockSession, decorateUrl: mockDecorateUrl });
        },
      );

      const { userEvent } = render(<SignInStart />, { wrapper });

      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));

      await waitFor(() => {
        expect(fixtures.clerk.setActive).toHaveBeenCalled();
      });
    });
  });

  describe('signUpIfMissing', () => {
    it('passes signUpIfMissing: true when combined flow and enumeration protection are enabled', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withEmailAddress();
        f.withEnumerationProtection();
      });
      props.setProps({ withSignUp: true });
      fixtures.signIn.create.mockReturnValueOnce(Promise.resolve({ status: 'needs_first_factor' } as SignInResource));
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.create).toHaveBeenCalledWith(
        expect.objectContaining({
          signUpIfMissing: true,
        }),
      );
    });

    it('does not pass signUpIfMissing when enumeration protection is disabled', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withEmailAddress();
      });
      props.setProps({ withSignUp: true });
      fixtures.signIn.create.mockReturnValueOnce(Promise.resolve({ status: 'needs_first_factor' } as SignInResource));
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.create).toHaveBeenCalledWith(
        expect.not.objectContaining({
          signUpIfMissing: true,
        }),
      );
    });

    it('does not pass signUpIfMissing when not in combined flow', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
        f.withEnumerationProtection();
      });
      fixtures.signIn.create.mockReturnValueOnce(Promise.resolve({ status: 'needs_first_factor' } as SignInResource));
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.create).toHaveBeenCalledWith(
        expect.not.objectContaining({
          signUpIfMissing: true,
        }),
      );
    });

    it('does not pass signUpIfMissing when password is present', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withEmailAddress();
        f.withPassword({ required: true });
        f.withEnumerationProtection();
      });
      props.setProps({ withSignUp: true });
      fixtures.signIn.create.mockReturnValueOnce(Promise.resolve({ status: 'needs_first_factor' } as SignInResource));
      const { container, userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      const passwordField = container.querySelector('#password-field') as Element;
      expect(passwordField).not.toBeNull();
      fireEvent.change(passwordField, { target: { value: 'some-password' } });
      const form = container.querySelector('form') as Element;
      fireEvent.submit(form);
      await waitFor(() => {
        expect(fixtures.signIn.create).toHaveBeenCalledWith(
          expect.not.objectContaining({
            signUpIfMissing: true,
          }),
        );
      });
    });

    it('does not pass signUpIfMissing when sign-up mode is restricted', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withEmailAddress();
        f.withEnumerationProtection();
        f.withRestrictedMode();
      });
      props.setProps({ withSignUp: true });
      fixtures.signIn.create.mockReturnValueOnce(Promise.resolve({ status: 'needs_first_factor' } as SignInResource));
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.create).toHaveBeenCalledWith(
        expect.not.objectContaining({
          signUpIfMissing: true,
        }),
      );
    });

    it('does not pass signUpIfMissing when sign-up mode is waitlist', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withEmailAddress();
        f.withEnumerationProtection();
        f.withWaitlistMode();
      });
      props.setProps({ withSignUp: true });
      fixtures.signIn.create.mockReturnValueOnce(Promise.resolve({ status: 'needs_first_factor' } as SignInResource));
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/email address/i), 'hello@clerk.com');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.create).toHaveBeenCalledWith(
        expect.not.objectContaining({
          signUpIfMissing: true,
        }),
      );
    });

    it('does not pass signUpIfMissing when the identifier is a username', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUsername();
        f.withEnumerationProtection();
      });
      props.setProps({ withSignUp: true });
      fixtures.signIn.create.mockReturnValueOnce(Promise.resolve({ status: 'needs_first_factor' } as SignInResource));
      const { userEvent } = render(<SignInStart />, { wrapper });
      await userEvent.type(screen.getByLabelText(/username/i), 'hello');
      await userEvent.click(screen.getByText('Continue'));
      expect(fixtures.signIn.create).toHaveBeenCalledWith(
        expect.not.objectContaining({
          signUpIfMissing: true,
        }),
      );
    });
  });

  describe('ticket flow', () => {
    it('calls the appropriate resource function upon detecting the ticket', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });
      fixtures.signIn.create.mockResolvedValueOnce({} as SignInResource);

      Object.defineProperty(window, 'location', {
        writable: true,
        value: { href: 'http://localhost/sign-in?__clerk_ticket=test_ticket' },
      });
      Object.defineProperty(window, 'history', {
        writable: true,
        value: { replaceState: vi.fn() },
      });

      render(
        <CardStateProvider>
          <SignInStart />
        </CardStateProvider>,
        { wrapper },
      );
      await waitFor(() =>
        expect(fixtures.signIn.create).toHaveBeenCalledWith({ strategy: 'ticket', ticket: 'test_ticket' }),
      );

      // don't remove the ticket quite yet
      expect(window.history.replaceState).not.toHaveBeenCalledWith(
        undefined,
        '',
        expect.not.stringContaining('__clerk_ticket'),
      );
    });

    it('removes the query param upon completion', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });
      fixtures.signIn.status = 'complete';
      fixtures.signIn.create.mockResolvedValueOnce(fixtures.signIn as SignInResource);

      Object.defineProperty(window, 'location', {
        writable: true,
        value: { href: 'http://localhost/sign-in?__clerk_ticket=test_ticket' },
      });
      Object.defineProperty(window, 'history', {
        writable: true,
        value: { replaceState: vi.fn() },
      });

      render(
        <CardStateProvider>
          <SignInStart />
        </CardStateProvider>,
        { wrapper },
      );
      await waitFor(() =>
        expect(fixtures.signIn.create).toHaveBeenCalledWith({ strategy: 'ticket', ticket: 'test_ticket' }),
      );

      expect(window.history.replaceState).toHaveBeenCalledWith(
        undefined,
        '',
        expect.not.stringContaining('__clerk_ticket'),
      );
    });

    it('stops short of the redirect when the instance offers an SSO bypass', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withEmailAddress();
      });
      fixtures.signIn.create.mockResolvedValueOnce({
        status: 'needs_first_factor',
        supportedFirstFactors: [{ strategy: 'enterprise_sso' }],
        ssoBypassFirstFactors: [
          { strategy: 'email_code', safeIdentifier: 'hello@clerk.com', emailAddressId: 'idn_hmac' },
        ],
      } as unknown as SignInResource);

      Object.defineProperty(window, 'location', {
        writable: true,
        value: { href: 'http://localhost/sign-in?__clerk_ticket=test_ticket' },
      });
      Object.defineProperty(window, 'history', {
        writable: true,
        value: { replaceState: vi.fn() },
      });

      render(
        <CardStateProvider>
          <SignInStart />
        </CardStateProvider>,
        { wrapper },
      );

      await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('factor-one'));
      expect(fixtures.signIn.authenticateWithRedirect).not.toHaveBeenCalled();
    });
  });

  describe('Captcha', () => {
    it('renders the captcha widget in the form (email) config', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withEmailAddress();
      });
      render(<SignInStart />, { wrapper });
      expect(document.getElementById(CAPTCHA_ELEMENT_ID)).not.toBeNull();
    });

    it('renders the captcha widget in the social-only (no form) config', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withSocialProvider({ provider: 'google' });
      });
      render(<SignInStart />, { wrapper });
      expect(document.getElementById(CAPTCHA_ELEMENT_ID)).not.toBeNull();
    });
  });

  describe('Captcha spotlight', () => {
    const getCaptcha = () => document.getElementById(CAPTCHA_ELEMENT_ID) as HTMLElement;

    it('inerts the form/social subtree while interactive — never the captcha or header — and restores', async () => {
      const { wrapper } = await createFixtures(f => {
        f.withEmailAddress();
        f.withSocialProvider({ provider: 'google' });
      });
      render(<SignInStart />, { wrapper });

      const google = screen.getByText(/continue with google/i);
      expect(google.closest('[inert]')).toBeNull();

      simulateCaptchaInteractive(getCaptcha());

      await waitFor(() => expect(google.closest('[inert]')).not.toBeNull());
      // The captcha widget and the header stay outside the inert subtree.
      expect(getCaptcha().closest('[inert]')).toBeNull();
      expect(screen.getByRole('heading').closest('[inert]')).toBeNull();

      simulateCaptchaResolved(getCaptcha());
      await waitFor(() => expect(google.closest('[inert]')).toBeNull());
    });

    mockWebAuthn(() => {
      it('keeps the passkey action available (outside the inert subtree) during the spotlight', async () => {
        const { wrapper } = await createFixtures(f => {
          f.withEmailAddress();
          f.withPasskey();
          f.withPasskeySettings({
            allow_autofill: false,
            show_sign_in_button: true,
          });
        });
        render(<SignInStart />, { wrapper });

        simulateCaptchaInteractive(getCaptcha());
        // Spotlight is active (the form is inert)...
        await waitFor(() => expect(screen.getByText(/email address/i).closest('[inert]')).not.toBeNull());
        // ...but the passkey action remains reachable.
        expect(screen.getByText('Use passkey instead').closest('[inert]')).toBeNull();
      });
    });
  });
});
