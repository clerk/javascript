import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Card } from '../../../components/card';
import { SecurityLockSquare } from '../../../icons/glyphs/security-lock-square';
import { VerificationMethodPicker } from '../verification-method-picker';

const noop = () => {};

const messages = { title: 'Title', backButton: 'Back', helpText: 'Stuck?', helpButton: 'Get help' };
const lead = { label: 'Reset your password', dividerLabel: 'Or, sign in with another method', onClick: noop };
const password = { id: 'password', label: 'Sign in with your password', icon: SecurityLockSquare };

function contentText() {
  const content = document.querySelector('.cl-card-content');
  return [...(content?.querySelectorAll('button, .cl-separator') ?? [])].map(element => element.textContent);
}

describe('VerificationMethodPicker with a lead action', () => {
  it('draws the action first, then the divider, then the methods', () => {
    render(
      <Card.Root>
        <VerificationMethodPicker
          messages={messages}
          lead={lead}
          methods={[password]}
          onSelect={noop}
          onHelp={noop}
        />
      </Card.Root>,
    );

    expect(contentText()).toEqual([
      'Reset your password',
      'Or, sign in with another method',
      'Sign in with your password',
    ]);
  });

  it('draws no divider when there is no other method', () => {
    render(
      <Card.Root>
        <VerificationMethodPicker
          messages={messages}
          lead={lead}
          methods={[]}
          onSelect={noop}
          onHelp={noop}
        />
      </Card.Root>,
    );

    expect(contentText()).toEqual(['Reset your password']);
  });
});

describe('VerificationMethodPicker with an error', () => {
  it('shows the error above the methods', () => {
    render(
      <Card.Root>
        <VerificationMethodPicker
          messages={messages}
          methods={[password]}
          globalErrorMessage='This password has been found as part of a breach.'
          onSelect={noop}
          onHelp={noop}
        />
      </Card.Root>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('This password has been found as part of a breach.');
  });
});
