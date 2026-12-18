import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../../__tests__/testing';
import { Card } from '../../../components/card';
import { SecurityLockSquare } from '../../../icons/glyphs/security-lock-square';
import { VerificationMethodPicker } from '../verification-method-picker';

const messages = { title: 'Title', backButton: 'Back', helpText: 'Stuck?', helpButton: 'Get help' };
const password = { id: 'password', label: 'Sign in with your password', icon: SecurityLockSquare };
const google = <button type='button'>Continue with Google</button>;

function leadWith(onClick: () => void) {
  return { label: 'Reset your password', dividerLabel: 'Or, sign in with another method', onClick };
}

async function renderPicker(props: Partial<Parameters<typeof VerificationMethodPicker>[0]> = {}) {
  const handlers = { onSelect: vi.fn(), onHelp: vi.fn(), onBack: vi.fn() };
  await render(
    <Card.Root>
      <VerificationMethodPicker
        messages={messages}
        methods={[password]}
        {...handlers}
        {...props}
      />
    </Card.Root>,
  );
  return handlers;
}

function contentText() {
  const content = document.querySelector('.cl-card-content');
  return [...(content?.querySelectorAll('button, .cl-separator') ?? [])].map(element => element.textContent);
}

describe('VerificationMethodPicker', () => {
  it('draws only the methods, Back and Get help when it gets nothing else', async () => {
    await renderPicker();

    expect(query.button.all().map(button => button.textContent)).toEqual([
      'Sign in with your password',
      'Back',
      'Get help',
    ]);
    expect(document.querySelector('.cl-separator')).toBeNull();
  });

  it('selects a method and goes back or to help', async () => {
    const handlers = await renderPicker();

    await click(query.button('Sign in with your password'));
    await click(query.button('Back'));
    await click(query.button('Get help'));

    expect(handlers.onSelect).toHaveBeenCalledWith('password');
    expect(handlers.onBack).toHaveBeenCalledTimes(1);
    expect(handlers.onHelp).toHaveBeenCalledTimes(1);
  });

  it('shows the error above the methods', async () => {
    await renderPicker({ globalErrorMessage: 'This password has been found as part of a breach.' });

    expect(query.alert()).toHaveTextContent('This password has been found as part of a breach.');
  });
});

describe('VerificationMethodPicker content order', () => {
  it('draws the lead action, its divider, `before`, then the methods', async () => {
    await renderPicker({ lead: leadWith(vi.fn()), before: google });

    expect(contentText()).toEqual([
      'Reset your password',
      'Or, sign in with another method',
      'Continue with Google',
      'Sign in with your password',
    ]);
  });

  it('draws the lead action, its divider, then the methods when it gets no `before`', async () => {
    await renderPicker({ lead: leadWith(vi.fn()) });

    expect(contentText()).toEqual([
      'Reset your password',
      'Or, sign in with another method',
      'Sign in with your password',
    ]);
  });

  it('draws `before` above the methods with no divider when it gets no lead action', async () => {
    await renderPicker({ before: google });

    expect(contentText()).toEqual(['Continue with Google', 'Sign in with your password']);
  });

  it('keeps the divider when only `before` is under the lead action', async () => {
    await renderPicker({ lead: leadWith(vi.fn()), before: google, methods: [] });

    expect(contentText()).toEqual(['Reset your password', 'Or, sign in with another method', 'Continue with Google']);
  });

  it('draws no divider when nothing is under the lead action', async () => {
    await renderPicker({ lead: leadWith(vi.fn()), methods: [] });

    expect(contentText()).toEqual(['Reset your password']);
  });
});

describe('VerificationMethodPicker first focus', () => {
  it('gives it to the lead action, never to `before`', async () => {
    const focusRef = createRef<HTMLElement>();
    await renderPicker({ lead: leadWith(vi.fn()), before: google, focusRef });

    expect(focusRef.current).toBe(query.button('Reset your password'));
  });

  it('gives it to the first method when there is no lead action, never to `before`', async () => {
    const focusRef = createRef<HTMLElement>();
    await renderPicker({ before: google, focusRef });

    expect(focusRef.current).toBe(query.button('Sign in with your password'));
  });
});

describe('VerificationMethodPicker inert states', () => {
  it.each([
    ['disabled', { disabled: true }],
    ['a method is pending', { pendingMethodId: 'password' }],
  ])('makes the lead action, the methods, Back and Get help inert while %s', async (_, props) => {
    const onLead = vi.fn();
    const handlers = await renderPicker({ lead: leadWith(onLead), ...props });

    for (const name of ['Reset your password', 'Sign in with your password', 'Back', 'Get help']) {
      const button = query.button(name);
      expect(button).toBeDisabled();
      await click(button);
    }

    expect(onLead).not.toHaveBeenCalled();
    expect(handlers.onSelect).not.toHaveBeenCalled();
    expect(handlers.onBack).not.toHaveBeenCalled();
    expect(handlers.onHelp).not.toHaveBeenCalled();
  });
});
