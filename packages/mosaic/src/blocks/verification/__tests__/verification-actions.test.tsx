import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import type { CardDensity } from '../../../components/card';
import { Card } from '../../../components/card';
import { VerificationBackupCode } from '../verification-backup-code';
import { VerificationCode } from '../verification-code';
import { VerificationHelp } from '../verification-help';
import { VerificationPasskey } from '../verification-passkey';
import { VerificationPassword } from '../verification-password';

const noop = () => {};

const copy = {
  title: 'Title',
  description: 'Description',
  fieldLabel: 'Field',
  fieldPlaceholder: '',
  showPasswordLabel: 'Show',
  hidePasswordLabel: 'Hide',
  primaryActionLabel: 'Continue',
  secondaryActionLabel: 'Back',
  pendingLabel: 'Pending',
};

const blocks: Record<string, ReactNode> = {
  VerificationCode: (
    <VerificationCode
      messages={copy}
      value=''
      onValueChange={noop}
      onSubmit={noop}
      onCancel={noop}
    />
  ),
  VerificationPassword: (
    <VerificationPassword
      messages={copy}
      value=''
      onValueChange={noop}
      onSubmit={noop}
      onCancel={noop}
    />
  ),
  VerificationPasskey: (
    <VerificationPasskey
      messages={copy}
      onSubmit={noop}
      onCancel={noop}
    />
  ),
  VerificationBackupCode: (
    <VerificationBackupCode
      messages={copy}
      value=''
      onValueChange={noop}
      onSubmit={noop}
      onCancel={noop}
    />
  ),
  VerificationHelp: (
    <VerificationHelp
      messages={{ title: 'Title', description: 'Description', supportButton: 'Continue', backButton: 'Back' }}
      onEmailSupport={noop}
      onBack={noop}
    />
  ),
};

function actionLabels(block: ReactNode, density: CardDensity) {
  render(<Card.Root density={density}>{block}</Card.Root>);
  const actions = document.querySelector('.cl-card-actions');
  return {
    layout: actions?.getAttribute('data-layout'),
    labels: [...(actions?.querySelectorAll('button') ?? [])].map(button => button.textContent),
  };
}

describe.each(Object.entries(blocks))('%s actions', (_, block) => {
  it('sit in a row with the primary last in a default card', () => {
    expect(actionLabels(block, 'default')).toEqual({ layout: 'row', labels: ['Back', 'Continue'] });
  });

  it('stack with the primary first in a relaxed card', () => {
    expect(actionLabels(block, 'relaxed')).toEqual({ layout: 'column', labels: ['Continue', 'Back'] });
  });
});

describe('VerificationCode with an exit action', () => {
  const block = (
    <VerificationCode
      messages={{ ...copy, secondaryActionLabel: 'Use another method' }}
      value=''
      onValueChange={noop}
      onSubmit={noop}
      onCancel={noop}
      exit={{ label: 'Back', onClick: noop }}
    />
  );

  it('puts the exit first in a row, before the secondary and the primary', () => {
    expect(actionLabels(block, 'default').labels).toEqual(['Back', 'Use another method', 'Continue']);
  });

  it('puts the exit last when stacked, after the primary and the secondary', () => {
    expect(actionLabels(block, 'relaxed').labels).toEqual(['Continue', 'Use another method', 'Back']);
  });

  it('keeps the exit when there is no secondary', () => {
    const exitOnly = (
      <VerificationCode
        messages={copy}
        value=''
        onValueChange={noop}
        onSubmit={noop}
        exit={{ label: 'Leave', onClick: noop }}
      />
    );
    expect(actionLabels(exitOnly, 'relaxed').labels).toEqual(['Continue', 'Leave']);
  });
});
