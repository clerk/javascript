import * as stylex from '@stylexjs/stylex';
import { screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { advance, click, focus, query, render } from '../../../__tests__/testing';
import { DirectionProvider } from '../../../primitives/direction-provider';
import { Field } from '../../field';
import { Otp } from '../otp';

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

function root(): HTMLElement {
  return screen.getByTestId('otp');
}

function slots(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('.cl-otp-slot'));
}

function input(): HTMLInputElement {
  const element = query.textbox();
  if (!(element instanceof HTMLInputElement)) {
    throw new Error('The code field is not an input');
  }
  return element;
}

describe('Mosaic Otp', () => {
  it('renders one named code field over a hidden slot per character', async () => {
    await render(
      <Otp
        data-testid='otp'
        maxLength={6}
        aria-label='Verification code'
      />,
    );

    expect(query.textbox('Verification code')).toHaveClass('cl-otp-input');
    expect(root()).toHaveAttribute('data-status', 'neutral');
    expect(slots()).toHaveLength(6);
    for (const slot of slots()) {
      expect(slot).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('defaults to six slots', async () => {
    await render(<Otp aria-label='Verification code' />);

    expect(slots()).toHaveLength(6);
    expect(input()).toHaveAttribute('maxlength', '6');
  });

  it('marks the field invalid when aria-invalid is passed directly', async () => {
    await render(
      <Otp
        data-testid='otp'
        aria-invalid
        maxLength={3}
        aria-label='Code'
      />,
    );

    expect(root()).toHaveAttribute('data-status', 'error');
    expect(input()).toHaveAttribute('aria-invalid', 'true');
  });

  it('marks the field and every slot invalid when the status is error', async () => {
    await render(
      <Otp
        data-testid='otp'
        maxLength={3}
        status='error'
        aria-label='Code'
      />,
    );
    expect(root()).toHaveAttribute('data-status', 'error');
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    for (const slot of slots()) {
      expect(slot).toHaveAttribute('data-status', 'error');
    }
  });

  it('reflects the success status without marking the field invalid', async () => {
    await render(
      <Otp
        data-testid='otp'
        maxLength={3}
        status='success'
        aria-label='Code'
      />,
    );
    expect(root()).toHaveAttribute('data-status', 'success');
    expect(input()).not.toHaveAttribute('aria-invalid');
    for (const slot of slots()) {
      expect(slot).toHaveAttribute('data-status', 'success');
    }
  });

  it('reflects and forwards the disabled state', async () => {
    await render(
      <Otp
        data-testid='otp'
        maxLength={3}
        disabled
        aria-label='Code'
      />,
    );
    expect(root()).toHaveAttribute('data-disabled', '');
    expect(input()).toBeDisabled();
    for (const slot of slots()) {
      expect(slot).toHaveAttribute('data-disabled', '');
    }
  });

  it('takes disabled and invalid from an enclosing Field', async () => {
    await render(
      <Field.Root
        disabled
        invalid
      >
        <Otp
          data-testid='otp'
          maxLength={3}
          aria-label='Code'
        />
      </Field.Root>,
    );
    expect(root()).toHaveAttribute('data-status', 'error');
    expect(root()).toHaveAttribute('data-disabled', '');
    expect(input()).toBeDisabled();
  });

  it('names and describes the code field from an enclosing Field', async () => {
    await render(
      <Field.Root>
        <Field.Label>Verification code</Field.Label>
        <Otp maxLength={3} />
        <Field.Description>Check your email.</Field.Description>
      </Field.Root>,
    );
    expect(query.textbox('Verification code')).toHaveAccessibleDescription('Check your email.');
  });

  it('points the Field label at the code field so clicking it focuses the code', async () => {
    await render(
      <Field.Root>
        <Field.Label>Verification code</Field.Label>
        <Otp maxLength={3} />
      </Field.Root>,
    );

    const label = query.text('Verification code');
    expect(input().id).not.toBe('');
    expect(label).toHaveAttribute('for', input().id);

    await click(label);
    expect(input()).toHaveFocus();
  });

  it('takes required from an enclosing Field', async () => {
    await render(
      <Field.Root required>
        <Field.Label>Verification code</Field.Label>
        <Otp
          maxLength={3}
          name='code'
        />
      </Field.Root>,
    );

    expect(input()).toBeRequired();
  });

  it('does not submit the code when an enclosing Field is disabled', async () => {
    await render(
      <Field.Root disabled>
        <Otp
          maxLength={3}
          name='code'
          defaultValue='123'
          aria-label='Code'
        />
      </Field.Root>,
    );

    expect(input()).not.toHaveAttribute('name');
  });

  it('submits the code under the given name', async () => {
    await render(
      <Otp
        maxLength={3}
        name='code'
        defaultValue='123'
        aria-label='Code'
      />,
    );
    expect(input()).toHaveAttribute('name', 'code');
    expect(input()).toHaveValue('123');
  });

  it('forwards its ref to the code field', async () => {
    const ref = React.createRef<HTMLInputElement>();

    await render(
      <Otp
        ref={ref}
        maxLength={3}
        aria-label='Code'
      />,
    );

    expect(ref.current).toBe(input());
  });

  it('merges xstyle atoms after the root atoms', async () => {
    await render(
      <Otp
        data-testid='otp'
        xstyle={atoms.spaced}
        aria-label='Verification code'
      />,
    );

    expect(root()).toHaveClass('cl-otp', stylex.props(atoms.spaced).className ?? '');
  });

  describe('groupSize', () => {
    it('puts a dash between groups that screen readers skip', async () => {
      await render(
        <Otp
          data-testid='otp'
          maxLength={8}
          groupSize={4}
          aria-label='Device code'
        />,
      );

      const dash = query.text('-');
      expect(dash).toHaveAttribute('aria-hidden', 'true');
      expect(slots()[3].compareDocumentPosition(dash) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(slots()[4].compareDocumentPosition(dash) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    });

    it('ends with a shorter group when the length does not divide evenly', async () => {
      await render(
        <Otp
          data-testid='otp'
          maxLength={7}
          groupSize={3}
          aria-label='Code'
        />,
      );

      expect(query.text.all('-')).toHaveLength(2);
    });
  });

  it('marks the root as rejected when it enters the error state, and not when it mounts in error', async () => {
    const { rerender } = await render(
      <Otp
        data-testid='otp'
        maxLength={3}
        status='error'
        aria-label='Code'
      />,
    );
    expect(root()).not.toHaveAttribute('data-rejected');

    await rerender(
      <Otp
        data-testid='otp'
        maxLength={3}
        status='neutral'
        aria-label='Code'
      />,
    );
    await rerender(
      <Otp
        data-testid='otp'
        maxLength={3}
        status='error'
        aria-label='Code'
      />,
    );
    expect(root()).toHaveAttribute('data-rejected');

    await rerender(
      <Otp
        data-testid='otp'
        maxLength={3}
        status='neutral'
        aria-label='Code'
      />,
    );
    expect(root()).not.toHaveAttribute('data-rejected');
  });

  it('dims only once a check outlasts the spin delay, so a quick check never flashes', async () => {
    vi.useFakeTimers();
    try {
      await render(
        <Field.Root
          disabled
          focusableWhenDisabled
        >
          <Otp
            data-testid='otp'
            maxLength={3}
            aria-label='Code'
          />
        </Field.Root>,
      );
      const ring = () => document.querySelector('.cl-otp-ring');

      await focus(input());
      expect(root()).toHaveAttribute('data-pending');
      expect(ring()).toHaveAttribute('data-visible');

      await advance(200);
      expect(ring()).not.toHaveAttribute('data-visible');
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the code left to right on a right-to-left page', async () => {
    await render(
      <DirectionProvider direction='rtl'>
        <Otp
          data-testid='otp'
          maxLength={4}
          aria-label='Code'
        />
      </DirectionProvider>,
    );
    expect(root()).toHaveAttribute('dir', 'ltr');
  });
});
