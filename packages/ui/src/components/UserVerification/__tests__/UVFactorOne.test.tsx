import { buildAccountsBaseUrl } from '@clerk/shared/buildAccountsBaseUrl';
import { ClerkAPIResponseError } from '@clerk/shared/error';
import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { bindCreateFixtures } from '@/test/create-fixtures';
import { render, screen } from '@/test/utils';

import { clearFetchCache } from '../../../hooks';
import { ResetPasswordAttemptProvider } from '../useResetPasswordAttempt';
import { UserVerificationFactorOne } from '../UserVerificationFactorOne';
import type { UserVerificationResetPassword } from '../utils';

type RenderedUserEvent = ReturnType<typeof render>['userEvent'];

const { createFixtures } = bindCreateFixtures('UserVerification');

describe('UserVerificationFactorOne', () => {
  /**
   * `<UserVerificationFactorOne/>` internally uses useFetch which caches the results, be sure to clear the cache before each test
   */
  beforeEach(() => {
    clearFetchCache();
  });

  it('renders the component for with strategy:password', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.withUser({ username: 'clerkuser' });
    });
    fixtures.session?.startVerification.mockResolvedValue({
      status: 'needs_first_factor',
      supportedFirstFactors: [{ strategy: 'password' }],
    });
    const { getByLabelText, getByText } = render(<UserVerificationFactorOne />, { wrapper });

    await waitFor(() => {
      getByText('Verification required');
      getByText('Enter your current password to continue');
      getByLabelText(/^password/i);
    });
  });

  it('renders the component for with strategy:email_code', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.withUser({ username: 'clerkuser' });
      f.withPreferredSignInStrategy({ strategy: 'otp' });
    });
    fixtures.session?.startVerification.mockResolvedValue({
      status: 'needs_first_factor',
      supportedFirstFactors: [{ strategy: 'password' }, { strategy: 'email_code' }],
    });
    fixtures.session?.prepareFirstFactorVerification.mockResolvedValue({});
    const { getByLabelText, getByText } = render(<UserVerificationFactorOne />, { wrapper });

    await waitFor(() => {
      getByText('Verification required');
      getByLabelText(/Enter verification code/i);
    });

    expect(fixtures.session?.prepareFirstFactorVerification).toHaveBeenCalledOnce();
  });

  it('renders the component for with strategy:phone_code', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.withUser({ username: 'clerkuser' });
      f.withPreferredSignInStrategy({ strategy: 'otp' });
    });
    fixtures.session?.startVerification.mockResolvedValue({
      status: 'needs_first_factor',
      supportedFirstFactors: [{ strategy: 'password' }, { strategy: 'phone_code' }],
    });
    fixtures.session?.prepareFirstFactorVerification.mockResolvedValue({});
    const { getByLabelText, getByText } = render(<UserVerificationFactorOne />, { wrapper });

    await waitFor(() => {
      getByText('Verification required');
      getByLabelText(/Enter verification code/i);
    });

    expect(fixtures.session?.prepareFirstFactorVerification).toHaveBeenCalledOnce();
  });

  describe('Submitting', () => {
    it('navigates to UserVerificationFactorTwo page when user submits first factor and second factor is enabled', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [{ strategy: 'password' }],
      });
      fixtures.session?.attemptFirstFactorVerification.mockResolvedValue({
        status: 'needs_second_factor',
        supportedFirstFactors: [{ strategy: 'password' }],
      });
      fixtures.session?.prepareSecondFactorVerification.mockResolvedValue({
        status: 'needs_second_factor',
        supportedFirstFactors: [{ strategy: 'password' }],
      });

      const { userEvent, getByLabelText, getByText } = render(<UserVerificationFactorOne />, { wrapper });

      await waitFor(() => getByText('Verification required'));
      await userEvent.type(getByLabelText(/^password/i), 'testtest');
      await userEvent.click(getByText('Continue'));

      expect(fixtures.session?.attemptFirstFactorVerification).toHaveBeenCalledWith({
        strategy: 'password',
        password: 'testtest',
      });

      await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('./factor-two'));
    });

    it('sets an active session when user submits first factor successfully and second factor does not exist', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [{ strategy: 'password' }],
      });
      fixtures.session?.attemptFirstFactorVerification.mockResolvedValue({
        status: 'complete',
        session: {
          id: '123',
        },
        supportedFirstFactors: [],
      });

      const { userEvent, getByLabelText, getByText } = render(<UserVerificationFactorOne />, { wrapper });

      await waitFor(() => getByText('Verification required'));
      await userEvent.type(getByLabelText(/^password/i), 'testtest');
      await userEvent.click(screen.getByText('Continue'));

      await waitFor(() => {
        expect(fixtures.clerk.setActive).toHaveBeenCalled();
      });
      expect(fixtures.session?.attemptFirstFactorVerification).toHaveBeenCalledTimes(1);
    });
  });

  describe('Use another method', () => {
    it('does not show use another method when password is the only first factor', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [{ strategy: 'password' }],
      });

      const { findByText, queryByText } = render(<UserVerificationFactorOne />, { wrapper });

      await findByText('Verification required');
      expect(queryByText('Use another method')).toBeNull();
      await findByText('Get help');
    });

    it('does not show use another method when email is the only first factor', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
        f.withPreferredSignInStrategy({ strategy: 'otp' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [
          {
            strategy: 'email_code',
            emailAddressId: 'email_1',
            safeIdentifier: 'xxx@hello.com',
          },
        ],
      });
      fixtures.session?.prepareFirstFactorVerification.mockResolvedValue({});

      const { findByText, queryByText } = render(<UserVerificationFactorOne />, { wrapper });

      await findByText('Verification required');
      expect(queryByText('Use another method')).toBeNull();
    });

    it('should list enabled first factor methods without the current one', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [
          {
            strategy: 'email_code',
            emailAddressId: 'email_1',
            safeIdentifier: 'xxx@hello.com',
          },
          {
            strategy: 'email_code',
            emailAddressId: 'email_2',
            safeIdentifier: 'xxx+1@hello.com',
          },
        ],
      });
      fixtures.session?.prepareFirstFactorVerification.mockResolvedValue({});

      const { getByText, getByRole } = render(<UserVerificationFactorOne />, { wrapper });

      await waitFor(() => {
        getByText('Verification required');
        getByText('Use another method');
      });

      await waitFor(() => {
        getByText('Use another method').click();
        expect(getByRole('button')).toHaveTextContent('Email code to xxx+1@hello.com');
        expect(getByRole('button')).not.toHaveTextContent('Email code to xxx@hello.com');
      });
    });

    it('can select another method', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [
          {
            strategy: 'email_code',
            emailAddressId: 'email_1',
            safeIdentifier: 'xxx@hello.com',
          },
          {
            strategy: 'email_code',
            emailAddressId: 'email_2',
            safeIdentifier: 'xxx+1@hello.com',
          },
        ],
      });
      fixtures.session?.prepareFirstFactorVerification.mockResolvedValue({});

      const { getByText, container } = render(<UserVerificationFactorOne />, { wrapper });

      await waitFor(() => {
        getByText('Verification required');
        expect(container).toHaveTextContent('xxx@hello.com');
        expect(container).not.toHaveTextContent('xxx+1@hello.com');
        getByText('Use another method');
      });

      await waitFor(() => {
        getByText('Use another method').click();
        getByText('Email code to xxx+1@hello.com').click();
      });

      await waitFor(() => {
        getByText('Verification required');
        expect(container).toHaveTextContent('xxx+1@hello.com');
      });
    });
  });

  describe('Enterprise SSO', () => {
    const oktaFactor = { strategy: 'enterprise_sso', enterpriseConnectionId: 'ec_1', enterpriseConnectionName: 'Okta' };
    const entraFactor = {
      strategy: 'enterprise_sso',
      enterpriseConnectionId: 'ec_2',
      enterpriseConnectionName: 'Entra',
    };
    const redirectUrl = new URL('https://clerk.example.com/v1/verify?token=abc');

    it('renders a button for the connection when enterprise SSO is the only first factor', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [oktaFactor],
      });

      const { findByText, findByRole, queryByText } = render(<UserVerificationFactorOne />, { wrapper });

      await findByText('Verification required');
      await findByRole('button', { name: /Okta/ });
      expect(queryByText('Use another method')).toBeNull();
    });

    it('renders one button per enterprise connection', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [oktaFactor, entraFactor],
      });

      const { findByRole } = render(<UserVerificationFactorOne />, { wrapper });

      await findByRole('button', { name: /Okta/ });
      await findByRole('button', { name: /Entra/ });
    });

    it('lists enterprise SSO under use another method when password is the starting factor', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [{ strategy: 'password' }, oktaFactor],
      });

      const { userEvent, findByText, findByRole, getByLabelText } = render(<UserVerificationFactorOne />, { wrapper });

      await findByText('Verification required');
      getByLabelText(/^password/i);

      await userEvent.click(await findByText('Use another method'));
      await userEvent.click(await findByText('Continue with Okta'));

      await findByText('Continue with your enterprise account to confirm it’s you');
      await findByRole('button', { name: /Okta/ });
    });

    it('redirects the page when the popup is blocked', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [oktaFactor],
      });
      fixtures.session?.prepareFirstFactorVerification.mockResolvedValue({
        firstFactorVerification: { externalVerificationRedirectURL: redirectUrl },
      });
      vi.spyOn(window, 'open').mockReturnValue(null);

      const { userEvent, findByRole } = render(<UserVerificationFactorOne />, { wrapper });

      await userEvent.click(await findByRole('button', { name: /Okta/ }));

      await waitFor(() => {
        expect(fixtures.session?.prepareFirstFactorVerification).toHaveBeenCalledWith(
          expect.objectContaining({
            strategy: 'enterprise_sso',
            enterpriseConnectionId: 'ec_1',
            redirectUrl: window.location.href,
            actionCompleteRedirectUrl: window.location.href,
          }),
        );
        expect(fixtures.clerk.navigate).toHaveBeenCalledWith(redirectUrl.href);
      });
      expect(fixtures.clerk.setActive).not.toHaveBeenCalled();
    });

    it('sends the email of the enterprise account that belongs to the connection', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({
          email_addresses: ['personal@example.com', 'demo@okta-demo.com'],
          enterprise_accounts: [
            {
              object: 'enterprise_account',
              id: 'eac_1',
              protocol: 'oauth',
              provider: 'oauth_custom_okta',
              email_address: 'demo@okta-demo.com',
              enterprise_connection_id: '',
              enterprise_connection: {
                id: 'copc_1',
                enterprise_connection_id: '',
                protocol: 'oauth',
                provider: 'oauth_custom_okta',
                name: 'Okta',
                domain: 'okta-demo.com',
                active: true,
              },
            },
          ],
        } as any);
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [{ ...oktaFactor, enterpriseConnectionProvider: 'oauth_custom_okta' }],
      });
      fixtures.session?.prepareFirstFactorVerification.mockResolvedValue({
        firstFactorVerification: { externalVerificationRedirectURL: redirectUrl },
      });
      vi.spyOn(window, 'open').mockReturnValue(null);

      const { userEvent, findByRole } = render(<UserVerificationFactorOne />, { wrapper });
      await userEvent.click(await findByRole('button', { name: /Okta/ }));

      const enterpriseEmailId = fixtures.session?.user?.emailAddresses.find(
        e => e.emailAddress === 'demo@okta-demo.com',
      )?.id;
      await waitFor(() =>
        expect(fixtures.session?.prepareFirstFactorVerification).toHaveBeenCalledWith(
          expect.objectContaining({ enterpriseConnectionId: 'ec_1', emailAddressId: enterpriseEmailId }),
        ),
      );
    });

    it('shows the API error when preparing the verification fails', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [oktaFactor],
      });
      fixtures.session?.prepareFirstFactorVerification.mockRejectedValue(
        new ClerkAPIResponseError('Unprocessable', {
          status: 422,
          data: [
            {
              code: 'form_conditional_param_missing',
              message: 'is required',
              long_message: 'email_address_id is required when strategy is enterprise_sso',
              meta: { param_name: 'email_address_id' },
            },
          ],
        }),
      );
      const popup = { closed: false, close: vi.fn(), location: { href: '' } };
      vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);

      const { userEvent, findByRole, findByText } = render(<UserVerificationFactorOne />, { wrapper });
      await userEvent.click(await findByRole('button', { name: /Okta/ }));

      await findByText(/email_address_id is required/);
      expect(popup.close).toHaveBeenCalled();
    });

    it('does not navigate the popup to a URL that is not http(s)', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [oktaFactor],
      });
      fixtures.session?.prepareFirstFactorVerification.mockResolvedValue({
        firstFactorVerification: { externalVerificationRedirectURL: new URL('data:text/html,sso') },
      });
      const popup = { closed: false, close: vi.fn(), location: { href: '' } };
      vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);

      const { userEvent, findByRole, getByRole } = render(<UserVerificationFactorOne />, { wrapper });
      await userEvent.click(await findByRole('button', { name: /Okta/ }));

      await waitFor(() => expect(popup.close).toHaveBeenCalled());
      expect(popup.location.href).toBe('');
      expect(getByRole('button', { name: /Okta/ })).toBeEnabled();
      expect(fixtures.clerk.navigate).not.toHaveBeenCalled();
    });

    it('redirects the page without opening a popup when oauthFlow is redirect', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      props.setProps({ oauthFlow: 'redirect' });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [oktaFactor],
      });
      fixtures.session?.prepareFirstFactorVerification.mockResolvedValue({
        firstFactorVerification: { externalVerificationRedirectURL: redirectUrl },
      });
      const open = vi.spyOn(window, 'open');

      const { userEvent, findByRole } = render(<UserVerificationFactorOne />, { wrapper });

      await userEvent.click(await findByRole('button', { name: /Okta/ }));

      await waitFor(() => expect(fixtures.clerk.navigate).toHaveBeenCalledWith(redirectUrl.href));
      expect(open).not.toHaveBeenCalled();
    });

    const openPopupAndStart = async (
      fixtures: Awaited<ReturnType<typeof createFixtures>>['fixtures'],
      wrapper: any,
    ) => {
      fixtures.session?.prepareFirstFactorVerification.mockResolvedValue({
        firstFactorVerification: { externalVerificationRedirectURL: redirectUrl },
      });
      const popup = { closed: false, close: vi.fn(), location: { href: '' } };
      vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);

      const rendered = render(<UserVerificationFactorOne />, { wrapper });
      await rendered.userEvent.click(await rendered.findByRole('button', { name: /Okta/ }));
      await waitFor(() => expect(popup.location.href).toBe(redirectUrl.href));
      expect(fixtures.clerk.navigate).not.toHaveBeenCalled();
      return { popup, ...rendered };
    };

    const popupReportsBack = (fixtures: Awaited<ReturnType<typeof createFixtures>>['fixtures'], data: object) =>
      window.dispatchEvent(
        new MessageEvent('message', { origin: buildAccountsBaseUrl(fixtures.clerk.frontendApi), data }),
      );

    const sessionVerifiesFirstFactorOnReload = (fixtures: Awaited<ReturnType<typeof createFixtures>>['fixtures']) =>
      vi.spyOn(fixtures.session!, 'reload').mockImplementation(async () => {
        fixtures.session!.factorVerificationAge = [0, -1];
        return fixtures.session!;
      });

    it('completes the verification once the popup reports back and the session confirms it', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        level: 'first_factor',
        supportedFirstFactors: [oktaFactor],
      });
      sessionVerifiesFirstFactorOnReload(fixtures);

      await openPopupAndStart(fixtures, wrapper);
      popupReportsBack(fixtures, { session: fixtures.session?.id });

      await waitFor(() => expect(fixtures.clerk.setActive).toHaveBeenCalledWith({ session: fixtures.session?.id }));
    });

    it('shows an error when the popup reports back but the session is not verified', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        level: 'first_factor',
        supportedFirstFactors: [oktaFactor],
      });
      fixtures.session!.factorVerificationAge = [-1, -1];
      vi.spyOn(fixtures.session!, 'reload').mockResolvedValue(fixtures.session!);

      const { findByText, getByRole } = await openPopupAndStart(fixtures, wrapper);
      popupReportsBack(fixtures, { return_url: 'https://app.example.com' });

      await findByText("Verification with your identity provider didn't complete. Please try again.");
      expect(getByRole('button', { name: /Okta/ })).toBeEnabled();
      expect(fixtures.clerk.setActive).not.toHaveBeenCalled();
    });

    it('continues to the second factor when the level is multi_factor', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      props.setProps({ level: 'multi_factor' });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        level: 'multi_factor',
        supportedFirstFactors: [oktaFactor],
      });
      sessionVerifiesFirstFactorOnReload(fixtures);

      await openPopupAndStart(fixtures, wrapper);
      popupReportsBack(fixtures, { session: fixtures.session?.id });

      await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('./factor-two'));
      expect(fixtures.clerk.setActive).not.toHaveBeenCalled();
    });

    it('re-enables the connection button when the popup is closed', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        level: 'first_factor',
        supportedFirstFactors: [oktaFactor],
      });

      const { popup, getByRole, queryByText } = await openPopupAndStart(fixtures, wrapper);
      popup.closed = true;

      await waitFor(() => expect(getByRole('button', { name: /Okta/ })).toBeEnabled(), { timeout: 3000 });
      expect(popup.close).toHaveBeenCalled();
      expect(queryByText('The popup was closed before the flow completed')).toBeNull();
      expect(fixtures.clerk.setActive).not.toHaveBeenCalled();
    });
  });

  describe('Get Help', () => {
    it.todo('should render the get help component when clicking the "Get Help" button');
  });

  describe('Password pwned, reset by code', () => {
    const resetFactor = {
      strategy: 'reset_password_email_code',
      emailAddressId: 'idn_1',
      safeIdentifier: 'xxx@hello.com',
    } as const;

    const apiError = (code: string, paramName = 'password') =>
      new ClerkAPIResponseError('Error', {
        data: [{ code, message: code, long_message: code, meta: { param_name: paramName } }],
        status: 422,
      });

    const completeWithReset = {
      status: 'complete',
      session: { id: 'sess_1' },
      supportedFirstFactors: [],
      firstFactorVerification: { strategy: 'reset_password_email_code' },
    };

    // Starts the modal with password + email code + a reset factor, and submits a breached password.
    const submitPwnedPassword = async (
      opts: {
        resetPassword?: UserVerificationResetPassword;
        // The button on the breached screen, which depends on whether the caller has a new password.
        resetButtonText?: string;
      } = {},
    ) => {
      const afterVerification = vi.fn();
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      props.setProps({ afterVerification, resetPassword: opts.resetPassword } as any);
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [
          { strategy: 'password' },
          { strategy: 'email_code', emailAddressId: 'idn_1', safeIdentifier: 'xxx@hello.com' },
          resetFactor,
        ],
      });
      fixtures.session?.prepareFirstFactorVerification.mockResolvedValue({});
      fixtures.session?.attemptFirstFactorVerification.mockRejectedValueOnce(apiError('form_password_pwned'));

      const utils = render(
        <ResetPasswordAttemptProvider>
          <UserVerificationFactorOne />
        </ResetPasswordAttemptProvider>,
        { wrapper },
      );
      await waitFor(() => utils.getByText('Verification required'));
      await utils.userEvent.type(utils.getByLabelText(/^password/i), 'breached');
      await utils.userEvent.click(utils.getByText('Continue'));
      await screen.findByText(opts.resetButtonText ?? 'Reset your password');
      return { ...utils, fixtures, afterVerification };
    };

    const setNewPassword = async (userEvent: RenderedUserEvent, password: string) => {
      await userEvent.type(screen.getByLabelText(/^new password/i), password);
      await userEvent.type(screen.getByLabelText(/^confirm password/i), password);
      await userEvent.click(screen.getByRole('button', { name: /continue/i }));
    };

    // From the breached screen: reset, set a new password, and land on the code step.
    const reachResetCodeStep = async (userEvent: RenderedUserEvent) => {
      await userEvent.click(screen.getByText('Reset your password'));
      await setNewPassword(userEvent, 'a-much-better-password-123');
      await screen.findByText('Enter the code sent to your email to continue');
    };

    it('offers the reset and the other methods after a breached password', async () => {
      await submitPwnedPassword();

      screen.getByText('Password compromised');
      screen.getByText('Or, verify with another method');
      screen.getByText('Email code to xxx@hello.com');
    });

    it('resets with a new password and a code, then reports the reset', async () => {
      const { userEvent, fixtures, afterVerification } = await submitPwnedPassword();
      fixtures.session?.attemptFirstFactorVerification.mockResolvedValueOnce(completeWithReset);

      await userEvent.click(screen.getByText('Reset your password'));
      // Sign out of other sessions is checked by default
      expect(screen.getByRole('checkbox', { name: /sign out of all other devices/i })).toBeChecked();
      await setNewPassword(userEvent, 'a-much-better-password-123');
      await screen.findByText('Enter the code sent to your email to continue');
      screen.getByText('Verification required');
      await userEvent.type(screen.getByLabelText(/Enter verification code/i), '123456');

      await waitFor(() =>
        expect(afterVerification).toHaveBeenCalledWith({
          passwordReset: { newPassword: 'a-much-better-password-123', signOutOfOtherSessions: true },
        }),
      );
      expect(fixtures.session?.prepareFirstFactorVerification).toHaveBeenCalledOnce();
      expect(fixtures.session?.prepareFirstFactorVerification).toHaveBeenCalledWith(resetFactor);
      expect(fixtures.session?.attemptFirstFactorVerification).toHaveBeenLastCalledWith({
        strategy: 'reset_password_email_code',
        code: '123456',
        password: 'a-much-better-password-123',
        signOutOfOtherSessions: true,
      });
      expect(fixtures.clerk.setActive).toHaveBeenCalled();
    });

    it('returns to the new password step when the new password is rejected, without resending the code', async () => {
      const { userEvent, fixtures } = await submitPwnedPassword();
      fixtures.session?.attemptFirstFactorVerification.mockRejectedValueOnce(
        apiError('form_new_password_matches_current'),
      );

      await reachResetCodeStep(userEvent);
      await userEvent.type(screen.getByLabelText(/Enter verification code/i), '123456');

      await screen.findByText('Set new password');
      await setNewPassword(userEvent, 'another-better-password-456');
      await screen.findByText('Enter the code sent to your email to continue');
      expect(fixtures.session?.prepareFirstFactorVerification).toHaveBeenCalledOnce();
    });

    it('stays on the code step when the code is wrong', async () => {
      const { userEvent, fixtures } = await submitPwnedPassword();
      fixtures.session?.attemptFirstFactorVerification.mockRejectedValueOnce(apiError('form_code_incorrect', 'code'));

      await reachResetCodeStep(userEvent);
      await userEvent.type(screen.getByLabelText(/Enter verification code/i), '123456');

      await waitFor(() => expect(fixtures.session?.attemptFirstFactorVerification).toHaveBeenCalledTimes(2));
      screen.getByText('Enter the code sent to your email to continue');
    });

    it('goes to the second factor when one is still required', async () => {
      const { userEvent, fixtures } = await submitPwnedPassword();
      fixtures.session?.attemptFirstFactorVerification.mockResolvedValueOnce({
        status: 'needs_second_factor',
        supportedFirstFactors: [],
      });

      await reachResetCodeStep(userEvent);
      await userEvent.type(screen.getByLabelText(/Enter verification code/i), '123456');

      await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('./factor-two'));
    });

    it('skips the new password step when the caller already has one', async () => {
      const { userEvent, fixtures, afterVerification } = await submitPwnedPassword({
        resetPassword: { password: 'from-the-form-123', signOutOfOtherSessions: false },
        resetButtonText: 'Email code to xxx@hello.com',
      });
      fixtures.session?.attemptFirstFactorVerification.mockResolvedValueOnce(completeWithReset);

      // The copy is about saving the chosen password, not resetting it
      screen.getByText("Your current password was found in a data breach. Confirm it's you to save your new password.");
      expect(screen.queryByText('Reset your password')).not.toBeInTheDocument();
      expect(screen.queryByText(/please reset your password/i)).not.toBeInTheDocument();
      // The plain email code to the same address would be a duplicate button
      expect(screen.getAllByText('Email code to xxx@hello.com')).toHaveLength(1);

      await userEvent.click(screen.getByText('Email code to xxx@hello.com'));
      await screen.findByText('Check your email');
      screen.getByText('Enter the code sent to your email address to save your new password');
      await userEvent.type(screen.getByLabelText(/Enter verification code/i), '123456');

      await waitFor(() =>
        expect(afterVerification).toHaveBeenCalledWith({
          passwordReset: { newPassword: 'from-the-form-123', signOutOfOtherSessions: false },
        }),
      );
      expect(fixtures.session?.attemptFirstFactorVerification).toHaveBeenLastCalledWith({
        strategy: 'reset_password_email_code',
        code: '123456',
        password: 'from-the-form-123',
        signOutOfOtherSessions: false,
      });
    });

    it('resets with a new password picked in the modal after the caller password was rejected', async () => {
      const { userEvent, fixtures, afterVerification } = await submitPwnedPassword({
        resetPassword: { password: 'from-the-form-123', signOutOfOtherSessions: false },
        resetButtonText: 'Email code to xxx@hello.com',
      });
      fixtures.session?.attemptFirstFactorVerification
        .mockRejectedValueOnce(apiError('form_password_pwned'))
        .mockResolvedValueOnce(completeWithReset);

      // The caller's password is rejected with the code
      await userEvent.click(screen.getByText('Email code to xxx@hello.com'));
      await screen.findByText('Check your email');
      await userEvent.type(screen.getByLabelText(/Enter verification code/i), '123456');
      await screen.findByText('Set new password');

      // The user picks another password in the modal
      await userEvent.clear(screen.getByLabelText(/^new password/i));
      await userEvent.clear(screen.getByLabelText(/^confirm password/i));
      await setNewPassword(userEvent, 'another-better-password-456');

      await screen.findByText('Enter the code sent to your email address to save your new password');
      await userEvent.type(screen.getByLabelText(/Enter verification code/i), '123456');
      await waitFor(() =>
        expect(afterVerification).toHaveBeenCalledWith({
          passwordReset: { newPassword: 'another-better-password-456', signOutOfOtherSessions: false },
        }),
      );
      expect(fixtures.session?.attemptFirstFactorVerification).toHaveBeenLastCalledWith({
        strategy: 'reset_password_email_code',
        code: '123456',
        password: 'another-better-password-456',
        signOutOfOtherSessions: false,
      });
    });

    it('reports no reset when the user tried one but verified with a plain code', async () => {
      const { userEvent, fixtures, afterVerification } = await submitPwnedPassword();
      fixtures.session?.attemptFirstFactorVerification
        .mockRejectedValueOnce(apiError('form_new_password_matches_current'))
        .mockResolvedValueOnce({
          status: 'complete',
          session: { id: 'sess_1' },
          supportedFirstFactors: [],
          firstFactorVerification: { strategy: 'email_code' },
        });

      // The reset attempt is rejected, then the user verifies with the plain email code
      await reachResetCodeStep(userEvent);
      await userEvent.type(screen.getByLabelText(/Enter verification code/i), '123456');
      await screen.findByText('Set new password');
      await userEvent.click(screen.getByText('Back'));
      await userEvent.click(await screen.findByText('Email code to xxx@hello.com'));
      await userEvent.type(await screen.findByLabelText(/Enter verification code/i), '654321');

      await waitFor(() => expect(afterVerification).toHaveBeenCalledWith({ passwordReset: undefined }));
    });

    it('shows the error when an older clerk-js rejects the reset password code strategy', async () => {
      const { userEvent, fixtures } = await submitPwnedPassword();
      // What clerk-js versions without the reset strategies throw from prepareFirstFactorVerification
      fixtures.session?.prepareFirstFactorVerification.mockRejectedValueOnce(
        new Error(
          '🔒 Clerk: Strategy "reset_password_email_code" is not a valid strategy for Session.prepareFirstFactorVerification.',
        ),
      );

      await userEvent.click(screen.getByText('Reset your password'));
      await setNewPassword(userEvent, 'a-much-better-password-123');

      await screen.findByText('Something went wrong. Please try again.');
      expect(screen.queryByText(/is not a valid strategy/)).not.toBeInTheDocument();
    });

    it('goes back from the code step to the new password step, then to the breached screen, without old errors', async () => {
      const { userEvent, fixtures } = await submitPwnedPassword();
      fixtures.session?.prepareFirstFactorVerification.mockRejectedValueOnce(apiError('too_many_requests', ''));

      await userEvent.click(screen.getByText('Reset your password'));
      await setNewPassword(userEvent, 'a-much-better-password-123');
      await screen.findByText('Too many requests. Please try again in a bit.');

      await userEvent.click(screen.getByRole('button', { name: 'Back' }));
      await screen.findByText('Set new password');
      await userEvent.click(screen.getByText('Back'));
      await screen.findByText('Reset your password');
      expect(screen.queryByText('Too many requests. Please try again in a bit.')).not.toBeInTheDocument();
    });

    it("keeps the change password form's sign-out choice when its new password is rejected", async () => {
      const { userEvent, fixtures } = await submitPwnedPassword({
        resetPassword: { password: 'from-the-form-123', signOutOfOtherSessions: false },
        resetButtonText: 'Email code to xxx@hello.com',
      });
      fixtures.session?.attemptFirstFactorVerification.mockRejectedValueOnce(apiError('form_password_pwned'));

      await userEvent.click(screen.getByText('Email code to xxx@hello.com'));
      await screen.findByText('Check your email');
      await userEvent.type(screen.getByLabelText(/Enter verification code/i), '123456');

      await screen.findByText('Set new password');
      expect(screen.queryByRole('checkbox', { name: /sign out of all other devices/i })).not.toBeInTheDocument();
    });

    it('offers the reset after a compromised password', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [{ strategy: 'password' }, resetFactor],
      });
      fixtures.session?.attemptFirstFactorVerification.mockRejectedValueOnce(apiError('form_password_compromised'));

      const { userEvent, getByLabelText, getByText } = render(<UserVerificationFactorOne />, { wrapper });
      await waitFor(() => getByText('Verification required'));
      await userEvent.type(getByLabelText(/^password/i), 'compromised');
      await userEvent.click(getByText('Continue'));

      await screen.findByText('Reset your password');
      screen.getByText('Password compromised');
    });

    it('shows the error on the password card when no reset is offered', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.withUser({ username: 'clerkuser' });
      });
      fixtures.session?.startVerification.mockResolvedValue({
        status: 'needs_first_factor',
        supportedFirstFactors: [{ strategy: 'password' }],
      });
      fixtures.session?.attemptFirstFactorVerification.mockRejectedValueOnce(apiError('form_password_pwned'));

      const { userEvent, getByLabelText, getByText } = render(<UserVerificationFactorOne />, { wrapper });
      await waitFor(() => getByText('Verification required'));
      await userEvent.type(getByLabelText(/^password/i), 'breached');
      await userEvent.click(getByText('Continue'));

      await waitFor(() => expect(fixtures.session?.attemptFirstFactorVerification).toHaveBeenCalledOnce());
      expect(screen.queryByText('Reset your password')).not.toBeInTheDocument();
      getByText('Verification required');
    });
  });
});
