import { ClerkAPIResponseError, ClerkRuntimeError } from '@clerk/shared/error';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { bindCreateFixtures } from '@/test/create-fixtures';
import { sleep } from '@/ui/utils/sleep';

import { OTPCodeControl, OTPInputSlot, OTPRoot, useFieldOTP } from '../CodeControl';
import { withCardStateProvider } from '../contexts';
import { Field } from '../FieldControl';

const { createFixtures } = bindCreateFixtures('UserProfile');

// Mock the sleep utility
vi.mock('@/ui/utils/sleep', () => ({
  sleep: vi.fn(() => Promise.resolve()),
}));

// Helper to create a test component with OTP functionality
const createOTPComponent = (
  onCodeEntryFinished: (code: string, resolve: any, reject: any) => void,
  onResendCodeClicked?: () => void,
  _options?: { length?: number },
) => {
  const MockOTPWrapper = withCardStateProvider(() => {
    const otpField = useFieldOTP({
      onCodeEntryFinished,
      onResendCodeClicked,
    });

    return (
      <Field.Root {...otpField.otpControl.otpInputProps}>
        <OTPRoot
          otpControl={otpField.otpControl}
          isLoading={otpField.isLoading}
          onResendCode={otpField.onResendCode}
        >
          <OTPCodeControl />
          <Field.Feedback />
          <button
            type='button'
            onClick={otpField.onFakeContinue}
          >
            Continue
          </button>
        </OTPRoot>
      </Field.Root>
    );
  });

  return MockOTPWrapper;
};

const label = 'Enter verification code';
const testId = 'otp-input-segment';

const typeCode = async (input: HTMLElement, user: UserEvent, code = '123456') => {
  await user.click(input);
  await user.keyboard(code);
};

describe('CodeControl', () => {
  describe('OTPInputSlot', () => {
    it('allows its dimensions to be overridden', async () => {
      const { wrapper } = await createFixtures();

      const { getByTestId } = render(
        <OTPInputSlot
          char={null}
          hasFakeCaret={false}
          isActive={false}
          placeholderChar={null}
          sx={{ width: '2rem', height: '2rem' }}
        />,
        { wrapper },
      );

      expect(getByTestId(testId)).toHaveStyle({ width: '2rem', height: '2rem' });
    });
  });

  describe('OTPCodeControl', () => {
    it('renders 6 "fake" input fields by default', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn();
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getAllByTestId } = render(<Component />, { wrapper });
      const inputDivs = getAllByTestId(testId);

      expect(inputDivs).toHaveLength(6);
    });

    it('renders a transparent input for password manager compatibility', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn();
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getByLabelText } = render(<Component />, { wrapper });
      const input = getByLabelText(label);

      expect(input).toBeInTheDocument();
      expect(input).toHaveAttribute('aria-label', label);
      expect(input).toHaveAttribute('autoComplete', 'one-time-code');
      expect(input).toHaveAttribute('inputMode', 'numeric');
      expect(input).toHaveAttribute('pattern', '^\\d+$');
      expect(input).toHaveAttribute('maxLength', '6');
    });

    it('allows typing single digits in sequence', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn();
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getAllByTestId, getByLabelText } = render(<Component />, { wrapper });
      const user = userEvent.setup();

      const input = getByLabelText(label);
      await user.click(input);
      await user.keyboard('123');

      const inputDivs = getAllByTestId(testId);

      expect(inputDivs[0]).toHaveTextContent('1');
      expect(inputDivs[1]).toHaveTextContent('2');
      expect(inputDivs[2]).toHaveTextContent('3');
      expect(inputDivs[3]).toHaveAttribute('data-focus-within', 'true');
      expect(inputDivs[4]).toBeEmptyDOMElement();
      expect(inputDivs[5]).toBeEmptyDOMElement();
    });

    it('calls onCodeEntryFinished when all 6 digits are entered', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn();
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getByLabelText } = render(<Component />, { wrapper });
      const user = userEvent.setup();
      const input = getByLabelText(label);

      await typeCode(input, user);

      await waitFor(() => {
        expect(onCodeEntryFinished).toHaveBeenCalledWith('123456', expect.any(Function), expect.any(Function));
      });
    });

    it('handles paste operations correctly', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn();
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getAllByTestId, getByLabelText } = render(<Component />, { wrapper });
      const user = userEvent.setup();

      const input = getByLabelText(label);
      const inputDivs = getAllByTestId(testId);

      await user.click(input);
      await user.paste('123456');
      await waitFor(() => {
        expect(inputDivs[0]).toHaveTextContent('1');
        expect(inputDivs[1]).toHaveTextContent('2');
        expect(inputDivs[2]).toHaveTextContent('3');
        expect(inputDivs[3]).toHaveTextContent('4');
        expect(inputDivs[4]).toHaveTextContent('5');
        expect(inputDivs[5]).toHaveTextContent('6');
      });
    });

    it('handles backspace to clear current field and move to previous', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn();
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getAllByTestId, getByLabelText } = render(<Component />, { wrapper });
      const user = userEvent.setup();

      const input = getByLabelText(label);
      const inputDivs = getAllByTestId(testId);

      // Type some digits
      await typeCode(input, user, '123{Backspace}');

      expect(inputDivs[0]).toHaveTextContent('1');
      expect(inputDivs[1]).toHaveTextContent('2');
      expect(inputDivs[2]).toHaveAttribute('data-focus-within', 'true');
    });

    it('prevents space input', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn();
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getAllByTestId, getByLabelText } = render(<Component />, { wrapper });
      const user = userEvent.setup();

      const input = getByLabelText(label);
      const inputDivs = getAllByTestId(testId);

      await typeCode(input, user, '{Space}');

      expect(input).toHaveValue('');
      expect(inputDivs[0]).toHaveAttribute('data-focus-within', 'true');
      expect(inputDivs[1]).toBeEmptyDOMElement();
      expect(inputDivs[2]).toBeEmptyDOMElement();
      expect(inputDivs[3]).toBeEmptyDOMElement();
      expect(inputDivs[4]).toBeEmptyDOMElement();
      expect(inputDivs[5]).toBeEmptyDOMElement();
    });

    it('filters non-numeric characters in autofill', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn();
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getAllByTestId, getByLabelText } = render(<Component />, { wrapper });
      const user = userEvent.setup();

      const input = getByLabelText(label);

      await user.click(input);
      await user.paste('1a2b3c');

      await waitFor(() => {
        expect(input).toHaveValue('');
      });

      await user.paste('123456');

      await waitFor(() => {
        expect(input).toHaveValue('123456');
      });

      const inputDivs = getAllByTestId(testId);
      await waitFor(() => {
        expect(inputDivs[0]).toHaveTextContent('1');
        expect(inputDivs[1]).toHaveTextContent('2');
        expect(inputDivs[2]).toHaveTextContent('3');
        expect(inputDivs[3]).toHaveTextContent('4');
        expect(inputDivs[4]).toHaveTextContent('5');
        expect(inputDivs[5]).toHaveTextContent('6');
      });
    });
  });

  describe('useFieldOTP hook', () => {
    it('handles successful code entry', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn((_code, resolve) => {
        resolve('success');
      });

      const Component = createOTPComponent(onCodeEntryFinished);

      const { getByLabelText } = render(<Component />, { wrapper });
      const user = userEvent.setup();
      const input = getByLabelText(label);

      await typeCode(input, user);
      await waitFor(() => {
        expect(onCodeEntryFinished).toHaveBeenCalledWith('123456', expect.any(Function), expect.any(Function));
      });
    });

    it('does not submit another code while a verification is in flight', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn();
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getByLabelText } = render(<Component />, { wrapper });
      const input = getByLabelText(label);

      fireEvent.change(input, { target: { value: '491400' } });
      fireEvent.change(input, { target: { value: '' } });
      fireEvent.change(input, { target: { value: '941050' } });

      expect(onCodeEntryFinished.mock.calls.map(([code]) => code)).toEqual(['491400']);
    });

    it('submits the latest code after an in-flight verification fails', async () => {
      const { wrapper } = await createFixtures();
      const rejects: Array<(err: unknown) => Promise<void>> = [];
      const onCodeEntryFinished = vi.fn((_code: string, _resolve: unknown, reject: (err: unknown) => Promise<void>) => {
        rejects.push(reject);
      });
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getByLabelText } = render(<Component />, { wrapper });
      const input = getByLabelText(label);

      for (const value of ['7', '', '7', '79', '799', '7995', '79955', '799555', '799559', '799558']) {
        fireEvent.change(input, { target: { value } });
      }

      await act(() => rejects[0](new ClerkRuntimeError('Incorrect code', { code: 'form_code_incorrect' })));

      await waitFor(() => {
        expect(onCodeEntryFinished).toHaveBeenCalledTimes(2);
      });
      expect(onCodeEntryFinished.mock.calls.map(([code]) => code)).toEqual(['799555', '799558']);
    });

    it('handles code entry errors', async () => {
      const { wrapper } = await createFixtures();

      const onCodeEntryFinished = vi.fn((_, __, reject) => {
        // Simulate synchronous error handling - just call reject
        const error = new ClerkRuntimeError('Invalid code', { code: 'invalid_code' });
        reject(error);
      });

      const Component = createOTPComponent(onCodeEntryFinished);

      const { getByLabelText } = render(<Component />, { wrapper });
      const user = userEvent.setup();
      const input = getByLabelText(label);

      await typeCode(input, user);
      await waitFor(() => {
        expect(onCodeEntryFinished).toHaveBeenCalledWith('123456', expect.any(Function), expect.any(Function));
      });
    });

    it('keeps OTP slots enabled after a field error resolves', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn((_, __, reject) => {
        const error = new ClerkAPIResponseError('Incorrect code', {
          data: [
            {
              code: 'form_code_incorrect',
              message: 'Incorrect code',
              long_message: 'Incorrect code',
              meta: { param_name: 'code' },
            },
          ],
          status: 422,
        });
        reject(error);
      });

      const Component = createOTPComponent(onCodeEntryFinished);
      const { getAllByTestId, getByLabelText, findByTestId } = render(<Component />, { wrapper });
      const user = userEvent.setup();
      const input = getByLabelText(label);

      await typeCode(input, user);

      const feedback = await findByTestId('form-feedback-error');
      expect(feedback).toHaveTextContent('Incorrect code');

      await waitFor(() => {
        expect(input).toHaveValue('');
      });

      const inputDivs = getAllByTestId(testId);
      for (const slot of inputDivs) {
        expect(slot).not.toHaveAttribute('data-disabled');
        expect(slot).not.toHaveAttribute('aria-disabled', 'true');
      }
    });

    it('shows a local validation error instead of submitting an empty code on Continue', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn();
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getByLabelText, getByRole, findByTestId } = render(<Component />, { wrapper });
      const user = userEvent.setup();

      await user.click(getByRole('button', { name: 'Continue' }));
      expect(onCodeEntryFinished).not.toHaveBeenCalled();
      expect(await findByTestId('form-feedback-error')).toHaveTextContent('Enter code.');

      const input = getByLabelText(label);
      await typeCode(input, user, '123');
      await user.click(getByRole('button', { name: 'Continue' }));
      expect(onCodeEntryFinished).not.toHaveBeenCalled();
    });

    it('does not trigger a duplicate submission when Continue is clicked while a code is in flight', async () => {
      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn();
      const Component = createOTPComponent(onCodeEntryFinished);

      const { getByLabelText, getByRole } = render(<Component />, { wrapper });
      const user = userEvent.setup();
      const input = getByLabelText(label);

      await typeCode(input, user);
      expect(onCodeEntryFinished).toHaveBeenCalledTimes(1);

      await user.click(getByRole('button', { name: 'Continue' }));
      expect(onCodeEntryFinished).toHaveBeenCalledTimes(1);
    });

    it('does not resubmit a failed code when Continue is clicked before reset completes', async () => {
      let resolveSleep!: () => void;
      vi.mocked(sleep).mockImplementationOnce(
        () =>
          new Promise<void>(resolve => {
            resolveSleep = resolve;
          }),
      );

      const { wrapper } = await createFixtures();
      const onCodeEntryFinished = vi.fn((_, __, reject) => {
        const error = new ClerkAPIResponseError('Incorrect code', {
          data: [
            {
              code: 'form_code_incorrect',
              message: 'Incorrect code',
              long_message: 'Incorrect code',
              meta: { param_name: 'code' },
            },
          ],
          status: 422,
        });
        reject(error);
      });

      const Component = createOTPComponent(onCodeEntryFinished);
      const { getByLabelText, getByRole, findByTestId } = render(<Component />, { wrapper });
      const user = userEvent.setup();
      const input = getByLabelText(label);

      await typeCode(input, user);
      expect(await findByTestId('form-feedback-error')).toHaveTextContent('Incorrect code');
      expect(input).toHaveValue('123456');

      await user.click(getByRole('button', { name: 'Continue' }));
      expect(onCodeEntryFinished).toHaveBeenCalledTimes(1);
      expect(await findByTestId('form-feedback-error')).toHaveTextContent('Incorrect code');

      await act(async () => {
        resolveSleep();
      });

      await waitFor(() => {
        expect(input).toHaveValue('');
      });
    });
  });
});
