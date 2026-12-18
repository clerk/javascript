import { ClerkAPIResponseError, ClerkRuntimeError } from '@clerk/shared/error';
import { PRESERVED_QUERYSTRING_PARAMS } from '@clerk/shared/internal/clerk-js/constants';
import type { SignInResource } from '@clerk/shared/types';
import { act, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bindCreateFixtures } from '@/test/create-fixtures';
import { fireEvent, render, screen } from '@/test/utils';

import { OptionsProvider } from '../../../contexts';
import { HashRouter, PathRouter } from '../../../router';
import { SignIn } from '../index';
import { SignInProtectCheck } from '../SignInProtectCheck';

vi.mock('@clerk/shared/internal/clerk-js/protectCheck', () => ({
  executeProtectCheck: vi.fn(),
}));

import { executeProtectCheck } from '@clerk/shared/internal/clerk-js/protectCheck';

const { createFixtures } = bindCreateFixtures('SignIn');

const mockExecute = executeProtectCheck as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  mockExecute.mockReset();
});

describe('SignInProtectCheck', () => {
  it('clears the invitation ticket when the sign-in completes on the challenge', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck();
    });
    const url = new URL(window.location.href);
    url.searchParams.set('__clerk_ticket', 'tkt_abc');
    window.history.replaceState({}, '', url.toString());

    mockExecute.mockResolvedValue('proof-abc');
    fixtures.signIn.submitProtectCheck.mockResolvedValue({
      status: 'complete',
      protectCheck: null,
      createdSessionId: 'sess_1',
    } as unknown as SignInResource);

    render(<SignInProtectCheck />, { wrapper });

    await waitFor(() => {
      expect(fixtures.clerk.setActive).toHaveBeenCalled();
    });
    expect(new URL(window.location.href).searchParams.get('__clerk_ticket')).toBeNull();
  });

  describe('enterprise SSO', () => {
    const enterpriseSSOSignIn = (supportedFirstFactors: unknown[]) =>
      ({
        status: 'needs_first_factor',
        protectCheck: null,
        createdSessionId: null,
        supportedFirstFactors,
      }) as unknown as SignInResource;

    it('hands off to the connection once the challenge resolves', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signIn.submitProtectCheck.mockResolvedValue(enterpriseSSOSignIn([{ strategy: 'enterprise_sso' }]));

      render(<SignInProtectCheck />, { wrapper });

      await waitFor(() => {
        expect(fixtures.signIn.authenticateWithRedirect).toHaveBeenCalledWith({
          strategy: 'enterprise_sso',
          redirectUrl: 'http://localhost:3000/#/sso-callback',
          redirectUrlComplete: '/',
          oidcPrompt: undefined,
          continueSignIn: true,
        });
      });
      expect(fixtures.router.navigate).not.toHaveBeenCalledWith('../factor-one');
    });

    it('stays on the challenge when preparing the hand-off raises another one', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signIn.submitProtectCheck.mockResolvedValue(enterpriseSSOSignIn([{ strategy: 'enterprise_sso' }]));
      fixtures.signIn.authenticateWithRedirect.mockImplementationOnce(() => {
        (fixtures.signIn as any).protectCheck = { status: 'pending', token: 'challenge-token-2' };
        throw new ClerkRuntimeError('challenge required', { code: 'protect_check_required' });
      });

      const { rerender } = render(<SignInProtectCheck />, { wrapper });

      await waitFor(() => {
        expect(fixtures.router.navigate).toHaveBeenCalledWith('.');
      });

      // The router mock doesn't navigate, so re-render as the resource update would, and check the
      // second challenge actually runs rather than just that we stayed on the route.
      rerender(<SignInProtectCheck />);
      await waitFor(() => {
        expect(mockExecute).toHaveBeenCalledTimes(2);
      });
      expect(mockExecute.mock.calls[1][0]).toMatchObject({ token: 'challenge-token-2' });
    });

    it('shows a failed hand-off and lets the user retry it, after clearing the challenge cancelled the run', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      // As in production, the submit clears the challenge on the live resource itself, so the next
      // render drops the challenge token and cancels the run that is still continuing the flow.
      fixtures.signIn.submitProtectCheck.mockImplementation(() => {
        Object.assign(fixtures.signIn as any, {
          protectCheck: null,
          status: 'needs_first_factor',
          supportedFirstFactors: [{ strategy: 'enterprise_sso' }],
        });
        return Promise.resolve(fixtures.signIn as unknown as SignInResource);
      });
      let failHandOff: (err: Error) => void = () => {};
      fixtures.signIn.authenticateWithRedirect
        .mockImplementationOnce(
          () =>
            new Promise<void>((_, reject) => {
              failHandOff = reject;
            }),
        )
        .mockResolvedValueOnce(undefined);

      const { rerender, userEvent } = render(<SignInProtectCheck />, { wrapper });
      await waitFor(() => {
        expect(fixtures.signIn.authenticateWithRedirect).toHaveBeenCalledTimes(1);
      });
      rerender(<SignInProtectCheck />);
      act(() => {
        failHandOff(new Error('network down'));
      });

      // The failure is reported rather than swallowed, and the spinner gives way to a retry.
      const retryButton = await screen.findByRole('button', { name: /try again/i });
      await userEvent.click(retryButton);
      await waitFor(() => {
        expect(fixtures.signIn.authenticateWithRedirect).toHaveBeenCalledTimes(2);
      });
    });

    it('routes to factor one when there is more than one connection to choose from', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signIn.submitProtectCheck.mockResolvedValue(
        enterpriseSSOSignIn([
          { strategy: 'enterprise_sso', enterpriseConnectionId: 'ent_1', enterpriseConnectionName: 'Okta' },
          { strategy: 'enterprise_sso', enterpriseConnectionId: 'ent_2', enterpriseConnectionName: 'Entra' },
        ]),
      );

      render(<SignInProtectCheck />, { wrapper });

      await waitFor(() => {
        expect(fixtures.router.navigate).toHaveBeenCalledWith('../factor-one');
      });
      expect(fixtures.signIn.authenticateWithRedirect).not.toHaveBeenCalled();
    });

    it('routes to factor one when the user has an SSO bypass to choose instead', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signIn.submitProtectCheck.mockResolvedValue({
        ...enterpriseSSOSignIn([{ strategy: 'enterprise_sso' }]),
        ssoBypassFirstFactors: [{ strategy: 'email_code', safeIdentifier: 'hello@clerk.com', emailAddressId: 'idn_1' }],
      } as unknown as SignInResource);

      render(<SignInProtectCheck />, { wrapper });

      // The start page shows the bypass card rather than redirecting, and the resume has to agree.
      await waitFor(() => {
        expect(fixtures.router.navigate).toHaveBeenCalledWith('../factor-one');
      });
      expect(fixtures.signIn.authenticateWithRedirect).not.toHaveBeenCalled();
    });
  });

  it('renders verification UI', async () => {
    const { wrapper } = await createFixtures(f => {
      f.startSignInWithProtectCheck();
    });
    mockExecute.mockReturnValue(new Promise(() => {})); // never resolves

    const { findByText } = render(<SignInProtectCheck />, { wrapper });

    expect(await findByText(/verifying your request/i)).toBeInTheDocument();
  });

  it('runs the SDK challenge and submits the proof token, then routes by status', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck({ sdkUrl: 'https://protect.example.com/v1.js' });
    });
    mockExecute.mockResolvedValue('proof-abc');
    fixtures.signIn.submitProtectCheck.mockResolvedValue({
      status: 'needs_first_factor',
      protectCheck: null,
      createdSessionId: null,
    } as unknown as SignInResource);

    render(<SignInProtectCheck />, { wrapper });

    await waitFor(() => {
      expect(mockExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          sdkUrl: 'https://protect.example.com/v1.js',
          token: 'challenge-token',
        }),
        expect.any(HTMLDivElement),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      expect(fixtures.signIn.submitProtectCheck).toHaveBeenCalledWith({ proofToken: 'proof-abc' });
      expect(fixtures.router.navigate).toHaveBeenCalledWith('../factor-one');
    });
  });

  it('routes to factor-two when status becomes needs_second_factor', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck();
    });
    mockExecute.mockResolvedValue('proof-abc');
    fixtures.signIn.submitProtectCheck.mockResolvedValue({
      status: 'needs_second_factor',
      protectCheck: null,
      createdSessionId: null,
    } as unknown as SignInResource);

    render(<SignInProtectCheck />, { wrapper });

    await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('../factor-two'));
  });

  it('finalizes the session when status becomes complete', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck();
    });
    mockExecute.mockResolvedValue('proof-abc');
    fixtures.signIn.submitProtectCheck.mockResolvedValue({
      status: 'complete',
      protectCheck: null,
      createdSessionId: 'sess_123',
    } as unknown as SignInResource);

    render(<SignInProtectCheck />, { wrapper });

    await waitFor(() => expect(fixtures.clerk.setActive).toHaveBeenCalled());
  });

  it('reloads the resource (does not run SDK) when expiresAt is in the past', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck({ expiresAt: Date.now() - 60_000 });
    });
    const reloadMock = vi.fn().mockResolvedValue(fixtures.signIn);
    (fixtures.signIn as any).reload = reloadMock;

    render(<SignInProtectCheck />, { wrapper });

    await waitFor(() => {
      expect(mockExecute).not.toHaveBeenCalled();
      expect(reloadMock).toHaveBeenCalled();
    });
  });

  it('routes on the refreshed resource when an expired-challenge reload clears the gate', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck({ expiresAt: Date.now() - 60_000 });
    });
    // The reload picks up a sign-in whose gate has cleared (the server advanced the flow on read).
    const reloadMock = vi.fn().mockImplementation(async () => {
      (fixtures.signIn as any).status = 'needs_first_factor';
      (fixtures.signIn as any).protectCheck = null;
      return fixtures.signIn;
    });
    (fixtures.signIn as any).reload = reloadMock;

    render(<SignInProtectCheck />, { wrapper });

    // Must continue the flow on the refreshed resource, not fail/strand on the still-expired branch.
    await waitFor(() => {
      expect(reloadMock).toHaveBeenCalled();
      expect(mockExecute).not.toHaveBeenCalled();
      expect(fixtures.router.navigate).toHaveBeenCalledWith('../factor-one');
    });
  });

  it('treats protect_check_already_resolved as a soft success, reloads, and continues the flow', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck();
    });
    mockExecute.mockResolvedValue('proof-abc');
    fixtures.signIn.submitProtectCheck.mockRejectedValue(
      new ClerkAPIResponseError('Already resolved', {
        data: [{ code: 'protect_check_already_resolved', message: 'Already resolved', long_message: '' }],
        status: 400,
        clerkTraceId: 'trace_123',
      }),
    );
    const reloadMock = vi.fn().mockResolvedValue(fixtures.signIn);
    (fixtures.signIn as any).reload = reloadMock;

    render(<SignInProtectCheck />, { wrapper });

    await waitFor(() => {
      expect(fixtures.signIn.submitProtectCheck).toHaveBeenCalled();
      // reload to refresh stale local state before re-routing
      expect(reloadMock).toHaveBeenCalled();
    });
  });

  it('self-navigates on a chained challenge', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck();
    });
    mockExecute.mockResolvedValue('proof-1');
    fixtures.signIn.submitProtectCheck.mockResolvedValue({
      status: 'needs_protect_check',
      protectCheck: {
        status: 'pending',
        token: 'challenge-token-2',
        sdkUrl: 'https://protect.example.com/sdk.js',
      },
      createdSessionId: null,
    } as unknown as SignInResource);

    render(<SignInProtectCheck />, { wrapper });

    await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('.'));
  });

  it('aborts the SDK signal and does not submit when unmounted mid-challenge', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck();
    });
    let capturedSignal: AbortSignal | undefined;
    let resolveProof: (token: string) => void;
    mockExecute.mockImplementation((_protectCheck, _container, opts) => {
      capturedSignal = opts?.signal;
      return new Promise<string>(resolve => {
        resolveProof = resolve;
      });
    });

    const { unmount } = render(<SignInProtectCheck />, { wrapper });

    await waitFor(() => expect(mockExecute).toHaveBeenCalled());
    expect(capturedSignal?.aborted).toBe(false);

    unmount();

    expect(capturedSignal?.aborted).toBe(true);

    // Even if the script later resolves (uncooperative SDK), submit must not fire
    resolveProof!('late-proof');
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(fixtures.signIn.submitProtectCheck).not.toHaveBeenCalled();
  });

  it('does not submit a proof token when the SDK challenge fails to execute', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck();
    });
    // executeProtectCheck always wraps load failures in ClerkRuntimeError; mirror that here
    // so handleError's known-error check passes and the rejection is fully consumed.
    mockExecute.mockRejectedValue(
      new ClerkRuntimeError('Protect check script failed to load', {
        code: 'protect_check_script_load_failed',
      }),
    );

    render(<SignInProtectCheck />, { wrapper });

    await waitFor(() => expect(mockExecute).toHaveBeenCalled());
    expect(fixtures.signIn.submitProtectCheck).not.toHaveBeenCalled();
  });

  it('finalizes the session when an already_resolved reload reveals a complete status', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck();
    });
    mockExecute.mockResolvedValue('proof-abc');
    fixtures.signIn.submitProtectCheck.mockRejectedValue(
      new ClerkAPIResponseError('Already resolved', {
        data: [{ code: 'protect_check_already_resolved', message: 'Already resolved', long_message: '' }],
        status: 400,
        clerkTraceId: 'trace_123',
      }),
    );
    // The reload surfaces a sign-in that has progressed straight to `complete`.
    const reloadMock = vi.fn().mockImplementation(async () => {
      (fixtures.signIn as any).status = 'complete';
      (fixtures.signIn as any).createdSessionId = 'sess_done';
      (fixtures.signIn as any).protectCheck = null;
      return fixtures.signIn;
    });
    (fixtures.signIn as any).reload = reloadMock;

    render(<SignInProtectCheck />, { wrapper });

    // Must finalize (setActive), not bounce to the start form with an unactivated session.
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
        f.startSignInWithProtectCheck();
      });
      let container: HTMLDivElement | undefined;
      let setWidgetVisible: ((visible: boolean) => Promise<void>) | undefined;
      mockExecute.mockImplementation((_protectCheck, el, opts) => {
        container = el as HTMLDivElement;
        setWidgetVisible = opts?.setWidgetVisible;
        return new Promise(() => {}); // never resolves; the check stays running
      });
      const utils = render(<SignInProtectCheck />, { wrapper });
      await waitFor(() => expect(mockExecute).toHaveBeenCalled());
      return { ...utils, container: container!, setWidgetVisible: setWidgetVisible! };
    };

    it('waits a beat before showing the spinner so near-instant checks never flash it', async () => {
      const { queryByLabelText, findByLabelText } = await renderWithPendingChallenge();

      // Inside the spin-delay window nothing shows yet (the card header is already
      // adequate feedback); the spinner only joins once the wait is genuinely long.
      expect(queryByLabelText(/loading/i)).not.toBeInTheDocument();
      expect(await findByLabelText(/loading/i)).toBeInTheDocument();
    });

    it('never shows the spinner for a check that completes before the delay', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-fast');
      fixtures.signIn.submitProtectCheck.mockResolvedValue({
        status: 'needs_first_factor',
        protectCheck: null,
        createdSessionId: null,
      } as unknown as SignInResource);

      const { queryByLabelText } = render(<SignInProtectCheck />, { wrapper });

      await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('../factor-one'));
      expect(queryByLabelText(/loading/i)).not.toBeInTheDocument();
      // The delayed timer must not fire the spinner after the run has already ended.
      await new Promise(resolve => setTimeout(resolve, 400));
      expect(queryByLabelText(/loading/i)).not.toBeInTheDocument();
    });

    it('drops the spinner immediately on failure, minDuration notwithstanding', async () => {
      const { wrapper } = await createFixtures(f => {
        f.startSignInWithProtectCheck();
      });
      let rejectRun: ((err: Error) => void) | undefined;
      mockExecute.mockImplementation(
        () =>
          new Promise((_, reject) => {
            rejectRun = reject;
          }),
      );

      const { findByRole, findByLabelText, queryByLabelText } = render(<SignInProtectCheck />, { wrapper });
      expect(await findByLabelText(/loading/i)).toBeInTheDocument();

      rejectRun!(
        new ClerkRuntimeError('Protect check script execution failed', { code: 'protect_check_execution_failed' }),
      );

      // The retry control and the spinner must not coexist — the error gate outranks
      // the spin-delay's minimum-visible duration.
      await findByRole('button', { name: /try again/i });
      expect(queryByLabelText(/loading/i)).not.toBeInTheDocument();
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

    it('ignores visibility signals from an abandoned run', async () => {
      const { wrapper } = await createFixtures(f => {
        f.startSignInWithProtectCheck();
      });
      let staleSetWidgetVisible: ((visible: boolean) => Promise<void>) | undefined;
      let rejectRun: ((err: Error) => void) | undefined;
      mockExecute
        .mockImplementationOnce((_protectCheck, _el, opts) => {
          staleSetWidgetVisible = opts?.setWidgetVisible;
          return new Promise((_, reject) => {
            rejectRun = reject;
          });
        })
        .mockImplementation(() => new Promise(() => {})); // retry run stays pending

      const { findByRole, findByLabelText, queryByLabelText } = render(<SignInProtectCheck />, { wrapper });
      await waitFor(() => expect(mockExecute).toHaveBeenCalled());

      rejectRun!(
        new ClerkRuntimeError('Protect check script execution failed', { code: 'protect_check_execution_failed' }),
      );
      const retryButton = await findByRole('button', { name: /try again/i });
      fireEvent.click(retryButton);
      await waitFor(() => expect(mockExecute).toHaveBeenCalledTimes(2));
      expect(await findByLabelText(/loading/i)).toBeInTheDocument();

      // The failed run's script is a zombie (the abort signal is best-effort); a late signal
      // from it must not flip visibility under the active run.
      await act(async () => {
        await staleSetWidgetVisible!(true);
      });
      expect(queryByLabelText(/loading/i)).toBeInTheDocument();
    });

    it('clears leftovers from a failed run so the retry starts with the spinner', async () => {
      const { wrapper } = await createFixtures(f => {
        f.startSignInWithProtectCheck();
      });
      let container: HTMLDivElement | undefined;
      let setWidgetVisible: ((visible: boolean) => Promise<void>) | undefined;
      let rejectRun: ((err: Error) => void) | undefined;
      mockExecute
        .mockImplementationOnce((_protectCheck, el, opts) => {
          container = el as HTMLDivElement;
          setWidgetVisible = opts?.setWidgetVisible;
          return new Promise((_, reject) => {
            rejectRun = reject;
          });
        })
        .mockImplementation((_protectCheck, el) => {
          container = el as HTMLDivElement;
          return new Promise(() => {}); // retry run stays pending
        });

      const { findByRole, findByLabelText, queryByLabelText } = render(<SignInProtectCheck />, { wrapper });
      await waitFor(() => expect(mockExecute).toHaveBeenCalled());

      // A widget shows, then the run fails (e.g. turnstile error-callback).
      container!.appendChild(document.createElement('div'));
      await act(async () => {
        await setWidgetVisible!(true);
      });
      expect(queryByLabelText(/loading/i)).not.toBeInTheDocument();
      rejectRun!(
        new ClerkRuntimeError('Protect check script execution failed', { code: 'protect_check_execution_failed' }),
      );

      const retryButton = await findByRole('button', { name: /try again/i });
      fireEvent.click(retryButton);

      // The new run owns the container: stale widget removed, spinner back — with no
      // counter-signal from the dead script.
      await waitFor(() => expect(mockExecute).toHaveBeenCalledTimes(2));
      expect(container!.childNodes.length).toBe(0);
      expect(await findByLabelText(/loading/i)).toBeInTheDocument();
    });
  });

  it('shows a retry control after a failure and re-runs the challenge when clicked', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithProtectCheck();
    });
    mockExecute
      .mockRejectedValueOnce(
        new ClerkRuntimeError('Protect check script failed to load', { code: 'protect_check_script_load_failed' }),
      )
      .mockResolvedValue('proof-retry');
    fixtures.signIn.submitProtectCheck.mockResolvedValue({
      status: 'needs_first_factor',
      protectCheck: null,
      createdSessionId: null,
    } as unknown as SignInResource);

    const { findByRole } = render(<SignInProtectCheck />, { wrapper });

    // Target the button by role: the error message itself also contains "try again".
    const retryButton = await findByRole('button', { name: /try again/i });
    fireEvent.click(retryButton);

    await waitFor(() => {
      expect(mockExecute).toHaveBeenCalledTimes(2);
      expect(fixtures.signIn.submitProtectCheck).toHaveBeenCalledWith({ proofToken: 'proof-retry' });
    });
  });

  describe('when the challenge expires', () => {
    const expiredFixture = () =>
      createFixtures(f => {
        f.startSignInWithProtectCheck({ expiresAt: Date.now() - 60_000 });
      });

    it('shows a reference the user can quote to support', async () => {
      const { wrapper, fixtures } = await expiredFixture();
      (fixtures.signIn as any).reload = vi.fn().mockResolvedValue(fixtures.signIn);

      const { findByText } = render(<SignInProtectCheck />, { wrapper });

      expect(await findByText('sia_2HseAXFGN12eqlwARPMxyyUa9o9 · protect_check_timed_out')).toBeInTheDocument();
      expect(await findByText('Reference')).toBeInTheDocument();
    });

    it('labels the reference and the button with its own localization keys', async () => {
      const { wrapper: Wrapper, fixtures } = await expiredFixture();
      (fixtures.signIn as any).reload = vi.fn().mockResolvedValue(fixtures.signIn);
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <Wrapper>
          <OptionsProvider
            value={{
              localization: {
                actionBlocked: { traceIdLabel: 'Trace ID' },
                signIn: { protectCheck: { referenceLabel: 'Support code', restartButton: 'Begin again' } },
              },
            }}
          >
            {children}
          </OptionsProvider>
        </Wrapper>
      );

      const { findByRole, getByText, queryByText } = render(<SignInProtectCheck />, { wrapper });

      expect(await findByRole('button', { name: 'Begin again' })).toBeInTheDocument();
      expect(getByText('Support code')).toBeInTheDocument();
      expect(queryByText('Trace ID')).not.toBeInTheDocument();
    });

    it('starts the attempt over on retry, because reloading returns the same expired challenge', async () => {
      const { wrapper, fixtures } = await expiredFixture();
      const reloadMock = vi.fn().mockResolvedValue(fixtures.signIn);
      (fixtures.signIn as any).reload = reloadMock;

      const { findByRole } = render(<SignInProtectCheck />, { wrapper });

      fireEvent.click(await findByRole('button', { name: /start over/i }));

      await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('..'));
      expect(reloadMock).toHaveBeenCalledTimes(1);
      expect(mockExecute).not.toHaveBeenCalled();
    });

    it('starts over on the first retry when the check expired while its script was still running', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck({ expiresAt: Date.now() + 60_000 });
      });
      const reloadMock = vi.fn().mockResolvedValue(fixtures.signIn);
      (fixtures.signIn as any).reload = reloadMock;
      mockExecute.mockImplementationOnce(() => {
        (fixtures.signIn as any).protectCheck.expiresAt = Date.now() - 1;
        return Promise.reject(
          new ClerkRuntimeError('Protect check script execution failed', {
            code: 'protect_check_execution_failed',
          }),
        );
      });

      const { findByRole } = render(<SignInProtectCheck />, { wrapper });

      fireEvent.click(await findByRole('button', { name: /start over/i }));

      await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('..'));
      expect(mockExecute).toHaveBeenCalledTimes(1);
      expect(reloadMock).not.toHaveBeenCalled();
    });

    describe('mounted in the routes', () => {
      const initialUrl = window.location.href;

      afterEach(() => {
        window.history.replaceState({}, '', initialUrl);
      });

      const setup = async () => {
        const { wrapper, fixtures, props } = await expiredFixture();
        (fixtures.signIn as any).reload = vi.fn().mockResolvedValue(fixtures.signIn);
        vi.mocked(fixtures.clerk.navigate).mockImplementation((to: string) => {
          window.history.pushState({}, '', new URL(to, window.location.href).href);
          return Promise.resolve();
        });
        return { wrapper, props };
      };

      it('returns to the sign-in start with path routing', async () => {
        const { wrapper, props } = await setup();
        props.setProps({ routing: 'path', path: '/sign-in' });
        window.history.replaceState({}, '', '/sign-in/protect-check');

        const { findByRole, queryByText } = render(
          <PathRouter basePath='/sign-in'>
            <SignIn />
          </PathRouter>,
          { wrapper },
        );
        fireEvent.click(await findByRole('button', { name: /start over/i }));

        await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
        await waitFor(() => expect(queryByText(/verifying your request/i)).not.toBeInTheDocument());
      });

      it('returns to the sign-in start with hash routing', async () => {
        const { wrapper } = await setup();
        window.history.replaceState({}, '', '/#/protect-check');

        const { findByRole, queryByText } = render(
          <HashRouter>
            <SignIn />
          </HashRouter>,
          { wrapper },
        );
        fireEvent.click(await findByRole('button', { name: /start over/i }));

        await waitFor(() => expect(window.location.hash).not.toContain('protect-check'));
        await waitFor(() => expect(queryByText(/verifying your request/i)).not.toBeInTheDocument());
      });

      it.each(['/sign-in/create/protect-check', '/sign-in/create/continue/protect-check'])(
        'returns to the sign-up start of the combined flow from %s',
        async path => {
          const { wrapper, fixtures, props } = await createFixtures(f => {
            f.startSignUpWithProtectCheck({ expiresAt: Date.now() - 60_000 });
          });
          props.setProps({ routing: 'path', path: '/sign-in', withSignUp: true });
          (fixtures.signUp as any).reload = vi.fn().mockResolvedValue(fixtures.signUp);
          vi.mocked(fixtures.clerk.navigate).mockImplementation((to: string) => {
            window.history.pushState({}, '', new URL(to, window.location.href).href);
            return Promise.resolve();
          });
          window.history.replaceState({}, '', path);

          const { findByRole, queryByText } = render(
            <React.Suspense fallback={null}>
              <PathRouter basePath='/sign-in'>
                <SignIn />
              </PathRouter>
            </React.Suspense>,
            { wrapper },
          );
          fireEvent.click(await findByRole('button', { name: /start over/i }));

          await waitFor(() => expect(window.location.pathname).toBe('/sign-in/create'));
          await waitFor(() => expect(queryByText(/verifying your request/i)).not.toBeInTheDocument());
        },
      );

      describe('with a ticket in the URL', () => {
        const ticketCreate = { strategy: 'ticket', ticket: 'tkt_abc' };
        const searchParam = (param: string) => new URL(window.location.href).searchParams.get(param);

        const setupTicket = async (expiresAt = Date.now() - 60_000) => {
          const { wrapper, fixtures, props } = await createFixtures(f => {
            f.withEmailAddress();
            f.startSignInWithProtectCheck({ expiresAt });
          });
          (fixtures.signIn as any).reload = vi.fn().mockResolvedValue(fixtures.signIn);
          fixtures.signIn.create.mockResolvedValueOnce(fixtures.signIn);
          vi.mocked(fixtures.clerk.navigate).mockImplementation((to: string) => {
            window.history.pushState({}, '', new URL(to, window.location.href).href);
            return Promise.resolve();
          });
          return { wrapper, fixtures, props };
        };

        const renderPath = (wrapper: React.ComponentType<any>) =>
          render(
            <PathRouter
              basePath='/sign-in'
              preservedParams={PRESERVED_QUERYSTRING_PARAMS}
            >
              <SignIn />
            </PathRouter>,
            { wrapper },
          );

        it('submits the ticket again after starting over with path routing', async () => {
          const { wrapper, fixtures, props } = await setupTicket();
          props.setProps({ routing: 'path', path: '/sign-in' });
          fixtures.signIn.create.mockResolvedValueOnce({
            status: 'complete',
            createdSessionId: 'sess_1',
          } as unknown as SignInResource);
          window.history.replaceState({}, '', '/sign-in?__clerk_ticket=tkt_abc&__clerk_status=sign_in');

          const { findByRole } = renderPath(wrapper);

          const retry = await findByRole('button', { name: /start over/i });
          expect(window.location.pathname).toBe('/sign-in/protect-check');
          expect(searchParam('__clerk_ticket')).toBe('tkt_abc');
          fireEvent.click(retry);

          await waitFor(() => expect(fixtures.clerk.setActive).toHaveBeenCalledTimes(1));
          expect(fixtures.signIn.create.mock.calls).toEqual([[ticketCreate], [ticketCreate]]);
          expect(searchParam('__clerk_ticket')).toBeNull();
        });

        it('shows the error when the ticket can no longer be used', async () => {
          const { wrapper, fixtures, props } = await setupTicket();
          props.setProps({ routing: 'path', path: '/sign-in' });
          fixtures.signIn.create.mockRejectedValueOnce(
            new ClerkAPIResponseError('Error', {
              data: [
                {
                  code: 'ticket_already_used',
                  message: 'already used',
                  long_message: 'This sign in token has already been used.',
                },
              ],
              status: 400,
            }),
          );
          window.history.replaceState({}, '', '/sign-in?__clerk_ticket=tkt_abc');

          const { findByRole, findByText } = renderPath(wrapper);
          fireEvent.click(await findByRole('button', { name: /start over/i }));

          expect(await findByText('This sign in token has already been used.')).toBeInTheDocument();
          expect(window.location.pathname).toBe('/sign-in');
        });

        it('submits the ticket again with hash routing without copying it into the fragment', async () => {
          const { wrapper, fixtures } = await setupTicket();
          fixtures.signIn.create.mockReturnValueOnce(new Promise(() => {}) as Promise<SignInResource>);
          window.history.replaceState({}, '', '/?__clerk_ticket=tkt_abc');

          const { findByRole } = render(
            <HashRouter preservedParams={PRESERVED_QUERYSTRING_PARAMS}>
              <SignIn />
            </HashRouter>,
            { wrapper },
          );

          const retry = await findByRole('button', { name: /start over/i });
          expect(window.location.hash).toContain('protect-check');
          expect(window.location.hash).not.toContain('tkt_abc');
          fireEvent.click(retry);

          await waitFor(() => expect(fixtures.signIn.create.mock.calls).toEqual([[ticketCreate], [ticketCreate]]));
          expect(window.location.hash).not.toContain('tkt_abc');
          expect(searchParam('__clerk_ticket')).toBe('tkt_abc');
        });

        it('keeps the ticket through a second challenge', async () => {
          const { wrapper, fixtures, props } = await setupTicket(Date.now() + 60_000);
          props.setProps({ routing: 'path', path: '/sign-in' });
          mockExecute.mockResolvedValueOnce('proof-1').mockReturnValue(new Promise(() => {}));
          fixtures.signIn.submitProtectCheck.mockImplementationOnce(() => {
            (fixtures.signIn as any).protectCheck = { ...fixtures.signIn.protectCheck, token: 'second-token' };
            return Promise.resolve(fixtures.signIn);
          });
          window.history.replaceState({}, '', '/sign-in?__clerk_ticket=tkt_abc');

          renderPath(wrapper);

          await waitFor(() => expect(mockExecute).toHaveBeenCalledTimes(2));
          expect(window.location.pathname).toBe('/sign-in/protect-check');
          expect(searchParam('__clerk_ticket')).toBe('tkt_abc');
        });

        it('keeps the ticket when the enterprise SSO hand-off raises the challenge', async () => {
          const { wrapper, fixtures, props } = await setupTicket();
          props.setProps({ routing: 'path', path: '/sign-in' });
          fixtures.signIn.create.mockReset();
          fixtures.signIn.create
            .mockResolvedValueOnce({
              status: 'needs_first_factor',
              supportedFirstFactors: [{ strategy: 'enterprise_sso' }],
            } as unknown as SignInResource)
            .mockReturnValueOnce(new Promise(() => {}) as Promise<SignInResource>);
          fixtures.signIn.authenticateWithRedirect.mockRejectedValueOnce(
            new ClerkRuntimeError('A protect check is required', { code: 'protect_check_required' }),
          );
          window.history.replaceState({}, '', '/sign-in?__clerk_ticket=tkt_abc');

          const { findByRole } = renderPath(wrapper);
          fireEvent.click(await findByRole('button', { name: /start over/i }));

          await waitFor(() => expect(fixtures.signIn.create.mock.calls).toEqual([[ticketCreate], [ticketCreate]]));
        });

        it('shows a rejected ticket error when the previous attempt only offered enterprise SSO', async () => {
          const { wrapper, fixtures, props } = await setupTicket();
          props.setProps({ routing: 'path', path: '/sign-in' });
          (fixtures.signIn as any).supportedFirstFactors = [{ strategy: 'enterprise_sso' }];
          fixtures.signIn.create.mockRejectedValueOnce(
            new ClerkAPIResponseError('Error', {
              data: [{ code: 'ticket_expired', message: 'expired', long_message: 'This invitation has expired.' }],
              status: 400,
            }),
          );
          window.history.replaceState({}, '', '/sign-in?__clerk_ticket=tkt_abc');

          const { findByRole, findByText } = renderPath(wrapper);
          fireEvent.click(await findByRole('button', { name: /start over/i }));

          expect(await findByText('This invitation has expired.')).toBeInTheDocument();
        });

        it('does not submit a rejected ticket again when a different sign-in starts over', async () => {
          const { wrapper, fixtures, props } = await setupTicket();
          props.setProps({ routing: 'path', path: '/sign-in' });
          fixtures.signIn.create.mockReset();
          fixtures.signIn.create
            .mockRejectedValueOnce(
              new ClerkAPIResponseError('Error', {
                data: [{ code: 'ticket_expired', message: 'expired', long_message: 'This invitation has expired.' }],
                status: 400,
              }),
            )
            .mockResolvedValueOnce({
              status: 'needs_first_factor',
              supportedFirstFactors: [{ strategy: 'enterprise_sso' }],
            } as unknown as SignInResource);
          fixtures.signIn.authenticateWithRedirect.mockRejectedValueOnce(
            new ClerkRuntimeError('A protect check is required', { code: 'protect_check_required' }),
          );
          window.history.replaceState({}, '', '/sign-in?__clerk_ticket=tkt_abc');

          const { findByRole, findByText, findByLabelText, queryByText } = renderPath(wrapper);
          await findByText('This invitation has expired.');
          fireEvent.change(await findByLabelText(/email address/i), { target: { value: 'other@clerk.com' } });
          fireEvent.click(await findByRole('button', { name: /continue/i }));
          fireEvent.click(await findByRole('button', { name: /start over/i }));

          await waitFor(() => expect(window.location.pathname).toBe('/sign-in'));
          await waitFor(() => expect(queryByText(/verifying your request/i)).not.toBeInTheDocument());
          expect(fixtures.signIn.create.mock.calls).toEqual([
            [ticketCreate],
            [expect.objectContaining({ identifier: 'other@clerk.com' })],
          ]);
        });

        it('retries an unexpired challenge in place without submitting the ticket again', async () => {
          const { wrapper, fixtures, props } = await setupTicket(Date.now() + 60_000);
          props.setProps({ routing: 'path', path: '/sign-in' });
          mockExecute
            .mockRejectedValueOnce(
              new ClerkRuntimeError('Protect check script failed to load', {
                code: 'protect_check_script_load_failed',
              }),
            )
            .mockReturnValue(new Promise(() => {}));
          window.history.replaceState({}, '', '/sign-in?__clerk_ticket=tkt_abc');

          const { findByRole } = renderPath(wrapper);
          fireEvent.click(await findByRole('button', { name: /try again/i }));

          await waitFor(() => expect(mockExecute).toHaveBeenCalledTimes(2));
          expect(window.location.pathname).toBe('/sign-in/protect-check');
          expect(searchParam('__clerk_ticket')).toBe('tkt_abc');
          expect(fixtures.signIn.create).toHaveBeenCalledTimes(1);
        });
      });

      it.each(['/sign-in/create/protect-check', '/sign-in/create/continue/protect-check'])(
        'submits the ticket again from %s in the combined flow',
        async path => {
          const { wrapper, fixtures, props } = await createFixtures(f => {
            f.withEmailAddress();
            f.startSignUpWithProtectCheck({ expiresAt: Date.now() - 60_000 });
          });
          props.setProps({ routing: 'path', path: '/sign-in', withSignUp: true });
          (fixtures.signUp as any).reload = vi.fn().mockResolvedValue(fixtures.signUp);
          fixtures.signUp.create.mockReturnValue(new Promise(() => {}) as any);
          vi.mocked(fixtures.clerk.navigate).mockImplementation((to: string) => {
            window.history.pushState({}, '', new URL(to, window.location.href).href);
            return Promise.resolve();
          });
          window.history.replaceState({}, '', `${path}?__clerk_ticket=tkt_abc`);

          const { findByRole } = render(
            <React.Suspense fallback={null}>
              <PathRouter
                basePath='/sign-in'
                preservedParams={PRESERVED_QUERYSTRING_PARAMS}
              >
                <SignIn />
              </PathRouter>
            </React.Suspense>,
            { wrapper },
          );
          fireEvent.click(await findByRole('button', { name: /start over/i }));

          await waitFor(() =>
            expect(fixtures.signUp.create).toHaveBeenCalledWith(
              expect.objectContaining({ strategy: 'ticket', ticket: 'tkt_abc' }),
            ),
          );
          expect(window.location.pathname).toBe('/sign-in/create');
          expect(fixtures.signIn.create).not.toHaveBeenCalled();
        },
      );
    });

    it('retries any other failure in place and shows its code', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck();
      });
      mockExecute
        .mockRejectedValueOnce(
          new ClerkRuntimeError('Protect check script failed to load', { code: 'protect_check_script_load_failed' }),
        )
        .mockReturnValue(new Promise(() => {}));

      const { findByRole, findByText } = render(<SignInProtectCheck />, { wrapper });

      expect(
        await findByText('sia_2HseAXFGN12eqlwARPMxyyUa9o9 · protect_check_script_load_failed'),
      ).toBeInTheDocument();
      fireEvent.click(await findByRole('button', { name: /try again/i }));

      await waitFor(() => expect(mockExecute).toHaveBeenCalledTimes(2));
      expect(fixtures.router.navigate).not.toHaveBeenCalledWith('..');
    });
  });

  describe('a sign-in that is pending an OAuth account transfer', () => {
    // An OAuth sign-in for an identity with no account yet comes back as `needs_identifier`
    // with a transferable first-factor verification: the server has recorded the transfer and
    // the client is expected to complete it as a sign-up. None of the interactive sign-in
    // steps apply, so before this the status fell to the default arm and returned to the
    // start form — which renders the transfer's error and then resets the attempt, discarding
    // the transfer for good.

    it('resumes the callback continuation instead of returning to the start form', async () => {
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck({ pendingOAuthTransfer: true, status: 'needs_identifier' });
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signIn.submitProtectCheck.mockResolvedValue({
        status: 'needs_identifier',
        protectCheck: null,
        createdSessionId: null,
        firstFactorVerification: { status: 'transferable' },
      } as unknown as SignInResource);

      render(<SignInProtectCheck />, { wrapper });

      await waitFor(() => {
        expect(fixtures.clerk.__internal_resumeAfterProtectCheck).toHaveBeenCalledWith(
          expect.objectContaining({ continuation: 'transfer_to_sign_up' }),
          expect.any(Function),
        );
      });
      // Dropping this param routes a completed transfer whose session has a pending task with
      // the component's base URL rather than its mounted route.
      expect(vi.mocked(fixtures.clerk.__internal_resumeAfterProtectCheck).mock.calls[0][0]).toHaveProperty(
        '__internal_navigateOnSetActive',
      );
      expect(fixtures.router.navigate).not.toHaveBeenCalledWith('..');
    });

    it('resumes even when the resolved sign-in no longer carries the transferable marker', async () => {
      // `SignIn.fromJSON` replaces `firstFactorVerification` wholesale on every write, so the
      // marker that routed us here is not guaranteed to survive `submitProtectCheck`. The
      // component latches it at mount for exactly this case; re-reading it afterwards would
      // silently fall back to the broken path.
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck({ pendingOAuthTransfer: true, status: 'needs_identifier' });
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signIn.submitProtectCheck.mockResolvedValue({
        status: 'needs_identifier',
        protectCheck: null,
        createdSessionId: null,
        firstFactorVerification: { status: null },
      } as unknown as SignInResource);

      render(<SignInProtectCheck />, { wrapper });

      await waitFor(() => {
        expect(fixtures.clerk.__internal_resumeAfterProtectCheck).toHaveBeenCalledWith(
          expect.objectContaining({ continuation: 'transfer_to_sign_up' }),
          expect.any(Function),
        );
      });
      // Dropping this param routes a completed transfer whose session has a pending task with
      // the component's base URL rather than its mounted route.
      expect(vi.mocked(fixtures.clerk.__internal_resumeAfterProtectCheck).mock.calls[0][0]).toHaveProperty(
        '__internal_navigateOnSetActive',
      );
      expect(fixtures.router.navigate).not.toHaveBeenCalledWith('..');
    });

    it('degrades to the pre-existing destination when the runtime predates the resume method', async () => {
      // @clerk/ui reaches apps independently of clerk-js, so a newer card can meet a runtime
      // that has no `__internal_resumeAfterProtectCheck`. An unconditional call throws there and
      // strands the very transfer this card exists to resume, so the call is feature-detected.
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck({ pendingOAuthTransfer: true, status: 'needs_identifier' });
      });
      (fixtures.clerk as unknown as Record<string, unknown>).__internal_resumeAfterProtectCheck = undefined;
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signIn.submitProtectCheck.mockResolvedValue({
        status: 'needs_identifier',
        protectCheck: null,
        createdSessionId: null,
        firstFactorVerification: { status: 'transferable' },
      } as unknown as SignInResource);

      render(<SignInProtectCheck />, { wrapper });

      await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('..'));
    });

    it('surfaces a message when the resumed continuation fails with a non-Clerk error', async () => {
      // `handleError` re-throws what it does not recognise, and the continuation can raise a plain
      // Error (a transient fetch failure, or a callback that did not complete). That throw escaped
      // the void-invoked challenge run, leaving the card with no spinner, no message and no retry --
      // stranding the user on the very flow this card exists to resume.
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck({ pendingOAuthTransfer: true, status: 'needs_identifier' });
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signIn.submitProtectCheck.mockResolvedValue({
        status: 'needs_identifier',
        protectCheck: null,
        createdSessionId: null,
        firstFactorVerification: { status: 'transferable' },
      } as unknown as SignInResource);
      vi.mocked(fixtures.clerk.__internal_resumeAfterProtectCheck).mockRejectedValue(new Error('Failed to fetch'));

      const { findByText } = render(<SignInProtectCheck />, { wrapper });

      expect(await findByText(/unable to complete action at this time/i)).toBeInTheDocument();
    });

    it('leaves an ordinary gated sign-in on the existing path', async () => {
      // The guard above must not divert every gated sign-in into the OAuth router.
      const { wrapper, fixtures } = await createFixtures(f => {
        f.startSignInWithProtectCheck();
      });
      mockExecute.mockResolvedValue('proof-abc');
      fixtures.signIn.submitProtectCheck.mockResolvedValue({
        status: 'needs_identifier',
        protectCheck: null,
        createdSessionId: null,
        firstFactorVerification: { status: null },
      } as unknown as SignInResource);

      render(<SignInProtectCheck />, { wrapper });

      await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('..'));
      expect(fixtures.clerk.__internal_resumeAfterProtectCheck).not.toHaveBeenCalled();
    });
  });

  it('routes stale standalone protect-check visits back to the flow start', async () => {
    // The sign-up card has had this guard since it shipped; without it this card renders an
    // empty shell forever on a back-button or a bookmarked URL.
    const { wrapper, fixtures } = await createFixtures(f => {
      f.startSignInWithEmailAddress();
    });
    fixtures.router.currentPath = '/sign-in/protect-check';
    fixtures.router.fullPath = '/sign-in';
    fixtures.router.indexPath = '/sign-in';

    const { queryByText } = render(<SignInProtectCheck />, { wrapper });

    // The card shell must not flash while the redirect below kicks in.
    expect(queryByText(/verifying your request/i)).not.toBeInTheDocument();

    await waitFor(() => expect(fixtures.router.navigate).toHaveBeenCalledWith('/sign-in'));
    expect(mockExecute).not.toHaveBeenCalled();
  });
});
