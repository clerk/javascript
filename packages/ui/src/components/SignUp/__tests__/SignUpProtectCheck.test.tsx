import { ClerkAPIResponseError, ClerkRuntimeError } from '@clerk/shared/error';
import { PRESERVED_QUERYSTRING_PARAMS } from '@clerk/shared/internal/clerk-js/constants';
import type { SignUpResource } from '@clerk/shared/types';
import { act, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bindCreateFixtures } from '@/test/create-fixtures';
import { fireEvent, render } from '@/test/utils';

import { OptionsProvider } from '../../../contexts';
import { HashRouter, PathRouter } from '../../../router';
import { SignUp } from '../index';
import { SignUpProtectCheck } from '../SignUpProtectCheck';

vi.mock('@clerk/shared/internal/clerk-js/protectCheck', () => ({
  executeProtectCheck: vi.fn(),
}));

import { executeProtectCheck } from '@clerk/shared/internal/clerk-js/protectCheck';

const { createFixtures } = bindCreateFixtures('SignUp');

const mockExecute = executeProtectCheck as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  mockExecute.mockReset();
});

describe('SignUpProtectCheck', () => {
  it('renders verification UI', async () => {
    const { wrapper } = await createFixtures(f => {
      f.startSignUpWithProtectCheck();
    });
    mockExecute.mockReturnValue(new Promise(() => {})); // never resolves; keeps spinner

    const { findByText } = render(<SignUpProtectCheck />, { wrapper });

    expect(await findByText(/verifying your request/i)).toBeInTheDocument();
  });

  it('keeps the standalone protect-check route mounted after protectCheck clears', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignUpWithProtectCheck();
    });
    fixtures.router.currentPath = '/sign-up/protect-check';
    fixtures.router.fullPath = '/sign-up';
    fixtures.router.indexPath = '/sign-up';
    fixtures.router.matches.mockImplementation((path?: string) => path === 'protect-check');
    mockExecute.mockReturnValue(new Promise(() => {}));

    const { findByText, queryByText, rerender } = render(<SignUp />, { wrapper });

    expect(await findByText(/verifying your request/i)).toBeInTheDocument();

    (fixtures.signUp as any).protectCheck = null;
    (fixtures.signUp as any).missingFields = [];
    rerender(<SignUp />);

    expect(queryByText(/verifying your request/i)).toBeInTheDocument();
    expect(fixtures.router.navigate).not.toHaveBeenCalledWith('/sign-up');
  });

  it('routes stale standalone protect-check visits back to the flow start', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignUpWithEmailAddress();
    });
    fixtures.router.currentPath = '/sign-up/protect-check';
    fixtures.router.fullPath = '/sign-up';
    fixtures.router.indexPath = '/sign-up';

    const { queryByText } = render(<SignUpProtectCheck />, { wrapper });

    // The card shell must not flash while the redirect below kicks in.
    expect(queryByText(/verifying your request/i)).not.toBeInTheDocument();

    await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('/sign-up'));
    expect(mockExecute).not.toHaveBeenCalled();
    expect(queryByText(/verifying your request/i)).not.toBeInTheDocument();
  });

  it('runs the SDK challenge with the URL and resource and submits the proof token', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignUpWithProtectCheck({ sdkUrl: 'https://protect.example.com/v1.js' });
    });
    mockExecute.mockResolvedValue('proof-abc');
    fixtures.signUp.submitProtectCheck.mockResolvedValue({
      status: 'complete',
      protectCheck: null,
      createdSessionId: 'sess_123',
    } as unknown as SignUpResource);

    render(<SignUpProtectCheck />, { wrapper });

    await waitFor(() => {
      expect(mockExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          sdkUrl: 'https://protect.example.com/v1.js',
          token: 'challenge-token',
        }),
        expect.any(HTMLDivElement),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      expect(fixtures.signUp.submitProtectCheck).toHaveBeenCalledWith({ proofToken: 'proof-abc' });
    });
  });

  it('reloads the resource (does not run SDK) when expiresAt is in the past', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignUpWithProtectCheck({ expiresAt: Date.now() - 60_000 });
    });
    const reloadMock = vi.fn().mockResolvedValue(fixtures.signUp);
    (fixtures.signUp as any).reload = reloadMock;

    render(<SignUpProtectCheck />, { wrapper });

    await waitFor(() => {
      expect(mockExecute).not.toHaveBeenCalled();
      expect(reloadMock).toHaveBeenCalled();
    });
  });

  it('treats protect_check_already_resolved as a soft success, reloads, and continues the flow', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignUpWithProtectCheck();
    });
    mockExecute.mockResolvedValue('proof-abc');
    fixtures.signUp.submitProtectCheck.mockRejectedValue(
      new ClerkAPIResponseError('Already resolved', {
        data: [{ code: 'protect_check_already_resolved', message: 'Already resolved', long_message: '' }],
        status: 400,
        clerkTraceId: 'trace_123',
      }),
    );
    const reloadMock = vi.fn().mockResolvedValue(fixtures.signUp);
    (fixtures.signUp as any).reload = reloadMock;

    render(<SignUpProtectCheck />, { wrapper });

    await waitFor(() => {
      expect(fixtures.signUp.submitProtectCheck).toHaveBeenCalled();
      // reload to refresh stale local state before re-routing
      expect(reloadMock).toHaveBeenCalled();
    });
  });

  it('re-runs on a chained challenge (self-navigates)', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignUpWithProtectCheck();
    });
    mockExecute.mockResolvedValue('proof-1');
    // Submit returns a sign-up that still has protectCheck set (chained)
    fixtures.signUp.submitProtectCheck.mockResolvedValue({
      status: 'missing_requirements',
      missingFields: ['protect_check'],
      protectCheck: {
        status: 'pending',
        token: 'challenge-token-2',
        sdkUrl: 'https://protect.example.com/sdk.js',
      },
    } as unknown as SignUpResource);

    render(<SignUpProtectCheck />, { wrapper });

    await waitFor(() => {
      // Self-navigates to '.' to re-render with the new challenge
      expect(fixtures.router.navigate).toHaveBeenCalledWith('.', { searchParams: expect.any(URLSearchParams) });
    });
  });

  it('aborts the SDK signal and does not submit when unmounted mid-challenge', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignUpWithProtectCheck();
    });
    let capturedSignal: AbortSignal | undefined;
    let resolveProof: (token: string) => void;
    mockExecute.mockImplementation((_protectCheck, _container, opts) => {
      capturedSignal = opts?.signal;
      return new Promise<string>(resolve => {
        resolveProof = resolve;
      });
    });

    const { unmount } = render(<SignUpProtectCheck />, { wrapper });

    await waitFor(() => expect(mockExecute).toHaveBeenCalled());
    expect(capturedSignal?.aborted).toBe(false);

    unmount();

    expect(capturedSignal?.aborted).toBe(true);

    // Even if the script later resolves (uncooperative SDK), submit must not fire
    resolveProof!('late-proof');
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(fixtures.signUp.submitProtectCheck).not.toHaveBeenCalled();
  });

  it('does not submit a proof token when the SDK challenge fails to execute', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignUpWithProtectCheck();
    });
    // executeProtectCheck always wraps load failures in ClerkRuntimeError; mirror that here
    // so handleError's known-error check passes and the rejection is fully consumed.
    mockExecute.mockRejectedValue(
      new ClerkRuntimeError('Protect check script failed to load', {
        code: 'protect_check_script_load_failed',
      }),
    );

    render(<SignUpProtectCheck />, { wrapper });

    await waitFor(() => expect(mockExecute).toHaveBeenCalled());
    expect(fixtures.signUp.submitProtectCheck).not.toHaveBeenCalled();
  });

  it('finalizes the session when an already_resolved reload reveals a complete status', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignUpWithProtectCheck();
    });
    mockExecute.mockResolvedValue('proof-abc');
    fixtures.signUp.submitProtectCheck.mockRejectedValue(
      new ClerkAPIResponseError('Already resolved', {
        data: [{ code: 'protect_check_already_resolved', message: 'Already resolved', long_message: '' }],
        status: 400,
        clerkTraceId: 'trace_123',
      }),
    );
    const reloadMock = vi.fn().mockImplementation(async () => {
      (fixtures.signUp as any).status = 'complete';
      (fixtures.signUp as any).createdSessionId = 'sess_done';
      (fixtures.signUp as any).protectCheck = null;
      (fixtures.signUp as any).missingFields = [];
      return fixtures.signUp;
    });
    (fixtures.signUp as any).reload = reloadMock;

    render(<SignUpProtectCheck />, { wrapper });

    await waitFor(() => {
      expect(reloadMock).toHaveBeenCalled();
      expect(fixtures.clerk.setActive).toHaveBeenCalled();
    });
  });

  describe('challenge widget visibility', () => {
    // Visibility is driven by the script, not observed from the DOM: executeProtectCheck hands
    // the script a `setWidgetVisible` callback in its init payload, and the script calls it
    // right before revealing UI in the container (and with `false` once the widget is done).
    const renderWithPendingChallenge = async () => {
      const { wrapper } = await createFixtures(f => {
        f.startSignUpWithProtectCheck();
      });
      let container: HTMLDivElement | undefined;
      let setWidgetVisible: ((visible: boolean) => Promise<void>) | undefined;
      mockExecute.mockImplementation((_protectCheck, el, opts) => {
        container = el as HTMLDivElement;
        setWidgetVisible = opts?.setWidgetVisible;
        return new Promise(() => {}); // never resolves; the check stays running
      });
      const utils = render(<SignUpProtectCheck />, { wrapper });
      await waitFor(() => expect(mockExecute).toHaveBeenCalled());
      return { ...utils, container: container!, setWidgetVisible: setWidgetVisible! };
    };

    it('waits a beat before showing the spinner so near-instant checks never flash it', async () => {
      const { queryByLabelText, findByLabelText } = await renderWithPendingChallenge();

      expect(queryByLabelText(/loading/i)).not.toBeInTheDocument();
      expect(await findByLabelText(/loading/i)).toBeInTheDocument();
    });

    it('hides the spinner while the script signals a visible widget and restores it on the counter-signal', async () => {
      const { setWidgetVisible, queryByText, queryByLabelText, findByLabelText } = await renderWithPendingChallenge();

      // Invisible phase (SDK loading / executing): the spinner is the progress indicator.
      expect(await findByLabelText(/loading/i)).toBeInTheDocument();
      // The label lives on the spinner itself — no visible "Loading" text (design-system
      // consistency; see the dogfooding thread).
      expect(queryByText(/loading/i)).not.toBeInTheDocument();

      // The script announces its widget. By the time the promise resolves, the spinner must
      // ALREADY be out of the DOM — that's the contract that lets the script reveal its UI
      // without a frame of overlap.
      let spinnerGoneAtResolve = false;
      await act(async () => {
        await setWidgetVisible(true);
        spinnerGoneAtResolve = queryByLabelText(/loading/i) === null;
      });
      expect(spinnerGoneAtResolve).toBe(true);

      // Widget done (e.g. solved, proof verification in flight): spinner takes back over.
      await act(async () => {
        await setWidgetVisible(false);
      });
      expect(await findByLabelText(/loading/i)).toBeInTheDocument();
    });

    it('keeps the empty challenge container out of the layout until the script signals visibility', async () => {
      const { container, setWidgetVisible } = await renderWithPendingChallenge();

      // No reserved height and no flex-gap slot while there is nothing to show.
      expect(container.style.minHeight).toBe('');
      expect(container.style.position).toBe('absolute');

      await act(async () => {
        await setWidgetVisible(true);
      });
      expect(container.style.position).toBe('static');
    });
  });

  it('continues an enterprise SSO sign-up with populated redirect urls', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignUpWithProtectCheck();
    });
    mockExecute.mockResolvedValue('proof-abc');
    const authenticateWithRedirect = vi.fn().mockResolvedValue(undefined);
    // Resolving the check is what first surfaces `enterprise_sso`: the identity is only known
    // once the challenge is out of the way, so this route owns the SSO hand-off.
    fixtures.signUp.submitProtectCheck.mockResolvedValue({
      status: 'missing_requirements',
      missingFields: ['enterprise_sso'],
      protectCheck: null,
      authenticateWithRedirect,
    } as unknown as SignUpResource);

    render(<SignUpProtectCheck />, { wrapper });

    await waitFor(() => expect(authenticateWithRedirect).toHaveBeenCalled());

    const params = authenticateWithRedirect.mock.calls[0][0];
    expect(params.strategy).toBe('enterprise_sso');
    expect(params.continueSignUp).toBe(true);
    expect(params.redirectUrl).toBeTruthy();
    expect(params.redirectUrlComplete).toBeTruthy();
  });

  describe('a sign-up whose external account already belongs to a user', () => {
    const oauthCallbackParams = {
      signInUrl: '/sign-in',
      signUpUrl: '/sign-up',
      signInForceRedirectUrl: '/after-sign-in',
    };

    const existingAccountSignUp = (extra: Record<string, unknown> = {}) =>
      ({
        status: 'missing_requirements',
        missingFields: ['email_address', 'password'],
        unverifiedFields: [],
        protectCheck: null,
        createdSessionId: null,
        verifications: {
          externalAccount: {
            status: 'transferable',
            strategy: 'oauth_google',
            error: { code: 'external_account_exists' },
          },
        },
        ...extra,
      }) as unknown as SignUpResource;

    it('resumes the callback continuation instead of asking for the missing fields', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignUpWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signUp.submitProtectCheck.mockResolvedValue(existingAccountSignUp());

      render(<SignUpProtectCheck oauthCallbackParams={oauthCallbackParams} />, { wrapper });

      await waitFor(() => {
        expect(fixtures.clerk.__internal_resumeAfterProtectCheck).toHaveBeenCalledWith(
          expect.objectContaining(oauthCallbackParams),
          expect.any(Function),
        );
      });
      expect(vi.mocked(fixtures.clerk.__internal_resumeAfterProtectCheck).mock.calls[0][0]).toHaveProperty(
        '__internal_navigateOnSetActive',
      );
      expect(fixtures.router.navigate.mock.calls.some(([to]: unknown[]) => to === '../continue')).toBe(false);
    });

    it('runs a chained challenge before resuming the callback continuation', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignUpWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signUp.submitProtectCheck.mockResolvedValue(
        existingAccountSignUp({
          missingFields: ['email_address', 'password', 'protect_check'],
          protectCheck: {
            status: 'pending',
            token: 'challenge-token-2',
            sdkUrl: 'https://protect.example.com/sdk.js',
          },
        }),
      );

      render(<SignUpProtectCheck oauthCallbackParams={oauthCallbackParams} />, { wrapper });

      await waitFor(() => {
        expect(fixtures.router.navigate).toHaveBeenCalledWith('.', { searchParams: expect.any(URLSearchParams) });
      });
      expect(fixtures.clerk.__internal_resumeAfterProtectCheck).not.toHaveBeenCalled();
    });

    it('degrades to the continue step when the runtime predates the resume method', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignUpWithProtectCheck();
      });
      (fixtures.clerk as unknown as Record<string, unknown>).__internal_resumeAfterProtectCheck = undefined;
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signUp.submitProtectCheck.mockResolvedValue(existingAccountSignUp());

      render(<SignUpProtectCheck oauthCallbackParams={oauthCallbackParams} />, { wrapper });

      await waitFor(() => {
        expect(fixtures.router.navigate).toHaveBeenCalledWith('../continue', {
          searchParams: expect.any(URLSearchParams),
        });
      });
    });

    it('surfaces a message when the resumed continuation fails with a non-Clerk error', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignUpWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signUp.submitProtectCheck.mockResolvedValue(existingAccountSignUp());
      vi.mocked(fixtures.clerk.__internal_resumeAfterProtectCheck).mockRejectedValue(new Error('Failed to fetch'));

      const { findByText } = render(<SignUpProtectCheck oauthCallbackParams={oauthCallbackParams} />, { wrapper });

      expect(await findByText(/unable to complete action at this time/i)).toBeInTheDocument();
    });

    it('retries the callback continuation after the transfer has cleared the sign-up', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignUpWithProtectCheck();
      });
      const liveSignUp = fixtures.signUp as unknown as Record<string, unknown>;
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signUp.submitProtectCheck.mockImplementation(() => {
        Object.assign(liveSignUp, existingAccountSignUp());
        return Promise.resolve(fixtures.signUp as unknown as SignUpResource);
      });
      vi.mocked(fixtures.clerk.__internal_resumeAfterProtectCheck)
        .mockImplementationOnce(() => {
          Object.assign(liveSignUp, {
            status: null,
            missingFields: [],
            verifications: { externalAccount: { status: null, error: null } },
          });
          return Promise.reject(new Error('Failed to fetch'));
        })
        .mockResolvedValue(undefined);

      const { findByRole } = render(<SignUpProtectCheck oauthCallbackParams={oauthCallbackParams} />, { wrapper });

      fireEvent.click(await findByRole('button', { name: /try again/i }));

      await waitFor(() => expect(fixtures.clerk.__internal_resumeAfterProtectCheck).toHaveBeenCalledTimes(2));
      expect(fixtures.router.navigate.mock.calls.some(([to]: unknown[]) => to === '../continue')).toBe(false);
    });

    it('leaves an ordinary gated sign-up on the existing path', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignUpWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signUp.submitProtectCheck.mockResolvedValue(
        existingAccountSignUp({ verifications: { externalAccount: { status: null, error: null } } }),
      );

      render(<SignUpProtectCheck oauthCallbackParams={oauthCallbackParams} />, { wrapper });

      await waitFor(() => {
        expect(fixtures.router.navigate).toHaveBeenCalledWith('../continue', {
          searchParams: expect.any(URLSearchParams),
        });
      });
      expect(fixtures.clerk.__internal_resumeAfterProtectCheck).not.toHaveBeenCalled();
    });

    it('finalizes a completed sign-up rather than resuming the callback continuation', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignUpWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signUp.submitProtectCheck.mockResolvedValue(
        existingAccountSignUp({ status: 'complete', missingFields: [], createdSessionId: 'sess_123' }),
      );

      render(<SignUpProtectCheck oauthCallbackParams={oauthCallbackParams} />, { wrapper });

      await waitFor(() => expect(fixtures.clerk.setActive).toHaveBeenCalled());
      expect(fixtures.clerk.__internal_resumeAfterProtectCheck).not.toHaveBeenCalled();
    });

    it('stays on the existing path when the mount was not given the callback params', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignUpWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signUp.submitProtectCheck.mockResolvedValue(existingAccountSignUp());

      render(<SignUpProtectCheck continuePath='..' />, { wrapper });

      await waitFor(() => {
        expect(fixtures.router.navigate).toHaveBeenCalledWith('..', { searchParams: expect.any(URLSearchParams) });
      });
      expect(fixtures.clerk.__internal_resumeAfterProtectCheck).not.toHaveBeenCalled();
    });

    describe('mounted in the sign-up routes', () => {
      const initialUrl = window.location.href;

      afterEach(() => {
        window.history.replaceState({}, '', initialUrl);
      });

      const setupRoutes = async () => {
        const { wrapper, fixtures, props } = await createFixtures(f => {
          f.startSignUpWithProtectCheck();
        });
        props.setProps({ routing: 'path', path: '/sign-up' });
        vi.mocked(fixtures.clerk.navigate).mockImplementation((to: string) => {
          const url = new URL(to, window.location.href);
          if (url.origin === window.location.origin) {
            window.history.pushState({}, '', url.href);
          }
          return Promise.resolve();
        });
        mockExecute.mockResolvedValue('proof-abc');
        fixtures.signUp.submitProtectCheck.mockResolvedValue(existingAccountSignUp());
        return { wrapper, fixtures };
      };

      const renderAt = (wrapper: React.FC<{ children: React.ReactNode }>, path: string) => {
        window.history.replaceState({}, '', path);
        return render(
          <PathRouter basePath='/sign-up'>
            <SignUp />
          </PathRouter>,
          { wrapper },
        );
      };

      it('resumes from the route an OAuth callback hands a challenged sign-up to', async () => {
        const { wrapper, fixtures } = await setupRoutes();

        renderAt(wrapper, '/sign-up/protect-check');

        await waitFor(() => {
          expect(fixtures.clerk.__internal_resumeAfterProtectCheck).toHaveBeenCalledWith(
            expect.objectContaining({
              continueSignUpUrl: '../continue',
              verifyEmailAddressUrl: '../verify-email-address',
              verifyPhoneNumberUrl: '../verify-phone-number',
              signUpProtectCheckUrl: '../protect-check',
            }),
            expect.any(Function),
          );
        });
        expect(window.location.pathname).toBe('/sign-up/protect-check');
      });

      it('returns a challenge raised by the continue form to that form', async () => {
        const { wrapper, fixtures } = await setupRoutes();

        renderAt(wrapper, '/sign-up/continue/protect-check');

        await waitFor(() => expect(window.location.pathname).toBe('/sign-up/continue'));
        expect(fixtures.clerk.__internal_resumeAfterProtectCheck).not.toHaveBeenCalled();
      });
    });
  });

  it('shows a retry control after a failure and re-runs the challenge when clicked', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignUpWithProtectCheck();
    });
    mockExecute
      .mockRejectedValueOnce(
        new ClerkRuntimeError('Protect check script failed to load', { code: 'protect_check_script_load_failed' }),
      )
      .mockResolvedValue('proof-retry');
    fixtures.signUp.submitProtectCheck.mockResolvedValue({
      status: 'complete',
      protectCheck: null,
      createdSessionId: 'sess_123',
    } as unknown as SignUpResource);

    const { findByRole } = render(<SignUpProtectCheck />, { wrapper });

    // Target the button by role: the error message itself also contains "try again".
    const retryButton = await findByRole('button', { name: /try again/i });
    fireEvent.click(retryButton);

    await waitFor(() => {
      expect(mockExecute).toHaveBeenCalledTimes(2);
      expect(fixtures.signUp.submitProtectCheck).toHaveBeenCalledWith({ proofToken: 'proof-retry' });
    });
  });

  describe('when the challenge expires', () => {
    const expiredFixture = () =>
      createFixtures(f => {
        f.startSignUpWithProtectCheck({ expiresAt: Date.now() - 60_000 });
      });

    it('shows a reference the user can quote to support', async () => {
      const { wrapper, fixtures } = await expiredFixture();
      (fixtures.signUp as any).reload = vi.fn().mockResolvedValue(fixtures.signUp);

      const { findByText } = render(<SignUpProtectCheck />, { wrapper });

      expect(await findByText('sua_2HseAXFGN12eqlwARPMxyyUa9o9 · protect_check_timed_out')).toBeInTheDocument();
      expect(await findByText('Reference')).toBeInTheDocument();
    });

    it('labels the reference and the button with its own localization keys', async () => {
      const { wrapper: Wrapper, fixtures } = await expiredFixture();
      (fixtures.signUp as any).reload = vi.fn().mockResolvedValue(fixtures.signUp);
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <Wrapper>
          <OptionsProvider
            value={{
              localization: {
                actionBlocked: { traceIdLabel: 'Trace ID' },
                signUp: { protectCheck: { referenceLabel: 'Support code', restartButton: 'Begin again' } },
              },
            }}
          >
            {children}
          </OptionsProvider>
        </Wrapper>
      );

      const { findByRole, getByText, queryByText } = render(<SignUpProtectCheck />, { wrapper });

      expect(await findByRole('button', { name: 'Begin again' })).toBeInTheDocument();
      expect(getByText('Support code')).toBeInTheDocument();
      expect(queryByText('Trace ID')).not.toBeInTheDocument();
    });

    it('starts the attempt over on retry, because reloading returns the same expired challenge', async () => {
      const { wrapper, fixtures } = await expiredFixture();
      const reloadMock = vi.fn().mockResolvedValue(fixtures.signUp);
      (fixtures.signUp as any).reload = reloadMock;

      const { findByRole } = render(<SignUpProtectCheck />, { wrapper });

      fireEvent.click(await findByRole('button', { name: /start over/i }));

      await waitFor(() =>
        expect(fixtures.router.navigate).toHaveBeenCalledWith('..', { searchParams: expect.any(URLSearchParams) }),
      );
      expect(reloadMock).toHaveBeenCalledTimes(1);
      expect(mockExecute).not.toHaveBeenCalled();
    });

    it('starts over on the first retry when the check expired while its script was still running', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignUpWithProtectCheck({ expiresAt: Date.now() + 60_000 });
      });
      const reloadMock = vi.fn().mockResolvedValue(fixtures.signUp);
      (fixtures.signUp as any).reload = reloadMock;
      mockExecute.mockImplementationOnce(() => {
        (fixtures.signUp as any).protectCheck.expiresAt = Date.now() - 1;
        return Promise.reject(
          new ClerkRuntimeError('Protect check script execution failed', {
            code: 'protect_check_execution_failed',
          }),
        );
      });

      const { findByRole } = render(<SignUpProtectCheck />, { wrapper });

      fireEvent.click(await findByRole('button', { name: /start over/i }));

      await waitFor(() =>
        expect(fixtures.router.navigate).toHaveBeenCalledWith('..', { searchParams: expect.any(URLSearchParams) }),
      );
      expect(mockExecute).toHaveBeenCalledTimes(1);
      expect(reloadMock).not.toHaveBeenCalled();
    });

    describe('mounted in the routes', () => {
      const initialUrl = window.location.href;

      afterEach(() => {
        window.history.replaceState({}, '', initialUrl);
      });

      const retryAt = async (path: string, basePath: string, routes: React.ReactNode) => {
        const { wrapper, fixtures, props } = await expiredFixture();
        props.setProps({ routing: 'path', path: basePath } as any);
        (fixtures.signUp as any).reload = vi.fn().mockResolvedValue(fixtures.signUp);
        vi.mocked(fixtures.clerk.navigate).mockImplementation((to: string) => {
          window.history.pushState({}, '', new URL(to, window.location.href).href);
          return Promise.resolve();
        });
        window.history.replaceState({}, '', path);

        const { findByRole, queryByText } = render(<PathRouter basePath={basePath}>{routes}</PathRouter>, { wrapper });
        fireEvent.click(await findByRole('button', { name: /start over/i }));
        return { queryByText };
      };

      it.each(['/sign-up/protect-check', '/sign-up/continue/protect-check'])(
        'returns to the sign-up start from %s',
        async path => {
          const { queryByText } = await retryAt(path, '/sign-up', <SignUp />);

          await waitFor(() => expect(window.location.pathname).toBe('/sign-up'));
          await waitFor(() => expect(queryByText(/verifying your request/i)).not.toBeInTheDocument());
        },
      );

      describe('with a ticket in the URL', () => {
        const setupTicket = async (expiresAt = Date.now() - 60_000) => {
          const { wrapper, fixtures, props } = await createFixtures(f => {
            f.withEmailAddress();
            f.withRestrictedMode();
            f.startSignUpWithProtectCheck({ expiresAt });
          });
          (fixtures.signUp as any).reload = vi.fn().mockResolvedValue(fixtures.signUp);
          fixtures.signUp.create.mockResolvedValueOnce(fixtures.signUp);
          vi.mocked(fixtures.clerk.navigate).mockImplementation((to: string) => {
            window.history.pushState({}, '', new URL(to, window.location.href).href);
            return Promise.resolve();
          });
          return { wrapper, fixtures, props };
        };

        const renderPath = (wrapper: React.ComponentType<any>) =>
          render(
            <PathRouter
              basePath='/sign-up'
              preservedParams={PRESERVED_QUERYSTRING_PARAMS}
            >
              <SignUp />
            </PathRouter>,
            { wrapper },
          );

        const ticketCreate = expect.objectContaining({ strategy: 'ticket', ticket: 'tkt_abc' });

        it.each(['__clerk_ticket', '__clerk_invitation_token'])(
          'submits %s again after starting over with path routing',
          async param => {
            const { wrapper, fixtures, props } = await setupTicket();
            props.setProps({ routing: 'path', path: '/sign-up' } as any);
            fixtures.signUp.create.mockReturnValueOnce(new Promise(() => {}) as Promise<SignUpResource>);
            window.history.replaceState({}, '', `/sign-up?${param}=tkt_abc`);

            const { findByRole } = renderPath(wrapper);
            fireEvent.click(await findByRole('button', { name: /start over/i }));

            await waitFor(() => expect(fixtures.signUp.create.mock.calls).toEqual([[ticketCreate], [ticketCreate]]));
            expect(window.location.pathname).toBe('/sign-up');
            expect(new URL(window.location.href).searchParams.get(param)).toBe('tkt_abc');
          },
        );

        it('submits the ticket again after starting over from the continue step', async () => {
          const { wrapper, fixtures, props } = await setupTicket();
          props.setProps({ routing: 'path', path: '/sign-up' } as any);
          fixtures.signUp.create.mockReset();
          fixtures.signUp.create.mockReturnValue(new Promise(() => {}) as Promise<SignUpResource>);
          window.history.replaceState({}, '', '/sign-up/continue/protect-check?__clerk_ticket=tkt_abc');

          const { findByRole } = renderPath(wrapper);
          fireEvent.click(await findByRole('button', { name: /start over/i }));

          await waitFor(() => expect(fixtures.signUp.create.mock.calls).toEqual([[ticketCreate]]));
          expect(window.location.pathname).toBe('/sign-up');
        });

        it('submits the ticket again after starting over with hash routing', async () => {
          const { wrapper, fixtures } = await setupTicket();
          fixtures.signUp.create.mockReturnValueOnce(new Promise(() => {}) as Promise<SignUpResource>);
          window.history.replaceState({}, '', '/?__clerk_ticket=tkt_abc');

          const { findByRole } = render(
            <HashRouter preservedParams={PRESERVED_QUERYSTRING_PARAMS}>
              <SignUp />
            </HashRouter>,
            { wrapper },
          );
          fireEvent.click(await findByRole('button', { name: /start over/i }));

          await waitFor(() => expect(fixtures.signUp.create.mock.calls).toEqual([[ticketCreate], [ticketCreate]]));
        });

        it('shows a rejected ticket error when the previous attempt was missing enterprise SSO', async () => {
          const { wrapper, fixtures, props } = await setupTicket();
          props.setProps({ routing: 'path', path: '/sign-up' } as any);
          (fixtures.signUp as any).missingFields = ['enterprise_sso'];
          fixtures.signUp.create.mockRejectedValueOnce(
            new ClerkAPIResponseError('Error', {
              data: [{ code: 'ticket_expired', message: 'expired', long_message: 'This invitation has expired.' }],
              status: 400,
            }),
          );
          window.history.replaceState({}, '', '/sign-up?__clerk_ticket=tkt_abc');

          const { findByRole, findByText } = renderPath(wrapper);
          fireEvent.click(await findByRole('button', { name: /start over/i }));

          expect(await findByText('This invitation has expired.')).toBeInTheDocument();
        });

        it('retries an unexpired challenge in place without submitting the ticket again', async () => {
          const { wrapper, fixtures, props } = await setupTicket(Date.now() + 60_000);
          props.setProps({ routing: 'path', path: '/sign-up' } as any);
          mockExecute
            .mockRejectedValueOnce(
              new ClerkRuntimeError('Protect check script failed to load', {
                code: 'protect_check_script_load_failed',
              }),
            )
            .mockReturnValue(new Promise(() => {}));
          window.history.replaceState({}, '', '/sign-up?__clerk_ticket=tkt_abc');

          const { findByRole } = renderPath(wrapper);
          fireEvent.click(await findByRole('button', { name: /try again/i }));

          await waitFor(() => expect(mockExecute).toHaveBeenCalledTimes(2));
          expect(window.location.pathname).toBe('/sign-up/protect-check');
          expect(fixtures.signUp.create).toHaveBeenCalledTimes(1);
        });
      });
    });

    it('retries any other failure in place and shows its code', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignUpWithProtectCheck();
      });
      mockExecute
        .mockRejectedValueOnce(
          new ClerkRuntimeError('Protect check script failed to load', { code: 'protect_check_script_load_failed' }),
        )
        .mockReturnValue(new Promise(() => {}));

      const { findByRole, findByText } = render(<SignUpProtectCheck />, { wrapper });

      expect(
        await findByText('sua_2HseAXFGN12eqlwARPMxyyUa9o9 · protect_check_script_load_failed'),
      ).toBeInTheDocument();
      fireEvent.click(await findByRole('button', { name: /try again/i }));

      await waitFor(() => expect(mockExecute).toHaveBeenCalledTimes(2));
      expect(fixtures.router.navigate).not.toHaveBeenCalled();
    });
  });
});
