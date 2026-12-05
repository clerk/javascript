import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { CardAlign } from '../../../components/card';
import { Card } from '../../../components/card';
import { VerificationCode } from '../verification-code';

const noop = () => {};

function codeFieldAlign(align: CardAlign) {
  render(
    <Card.Root align={align}>
      <VerificationCode
        messages={{
          title: 'Title',
          description: 'Description',
          fieldLabel: 'Code',
          primaryActionLabel: 'Continue',
          secondaryActionLabel: 'Back',
          pendingLabel: 'Pending',
        }}
        value='000000'
        errorMessage='Incorrect code. Try again.'
        onValueChange={noop}
        onSubmit={noop}
      />
    </Card.Root>,
  );
  return screen.getByText('Incorrect code. Try again.').closest('.cl-field-root')?.getAttribute('data-align');
}

describe('VerificationCode', () => {
  it('centers the code and its error in a centered card', () => {
    expect(codeFieldAlign('center')).toBe('center');
  });

  it('keeps the code and its error at the start in a start-aligned card', () => {
    expect(codeFieldAlign('start')).toBe('start');
  });
});
