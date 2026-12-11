import { describe, expect, it } from 'vitest';

import { applyAccountCredit, toNegativeAmount } from '../billing';

describe('applyAccountCredit', () => {
  const amount = {
    amount: 699,
    amountFormatted: '6.99',
    currency: 'USD',
    currencySymbol: '$',
  };

  it('subtracts the credit balance from the amount', () => {
    const creditBalance = {
      amount: 161,
      amountFormatted: '1.61',
      currency: 'USD',
      currencySymbol: '$',
    };

    expect(applyAccountCredit(amount, creditBalance)).toStrictEqual({
      amount: 538,
      amountFormatted: '5.38',
      currency: 'USD',
      currencySymbol: '$',
    });
  });

  it('floors the amount at zero when the credit balance exceeds it', () => {
    const creditBalance = {
      amount: 1000,
      amountFormatted: '10.00',
      currency: 'USD',
      currencySymbol: '$',
    };

    expect(applyAccountCredit(amount, creditBalance)).toStrictEqual({
      amount: 0,
      amountFormatted: '0.00',
      currency: 'USD',
      currencySymbol: '$',
    });
  });

  it('returns the amount unchanged when there is no credit balance', () => {
    expect(applyAccountCredit(amount, null)).toBe(amount);
    expect(applyAccountCredit(amount, undefined)).toBe(amount);
    expect(
      applyAccountCredit(amount, {
        amount: 0,
        amountFormatted: '0.00',
        currency: 'USD',
        currencySymbol: '$',
      }),
    ).toBe(amount);
  });

  it('returns the amount unchanged when the credit balance uses a different currency', () => {
    const creditBalance = {
      amount: 161,
      amountFormatted: '1.61',
      currency: 'EUR',
      currencySymbol: '€',
    };

    expect(applyAccountCredit(amount, creditBalance)).toBe(amount);
  });
});

describe('toNegativeAmount', () => {
  it('converts positive amounts to negative', () => {
    const amount = {
      amount: 100,
      amountFormatted: '1.00',
      currency: 'usd',
      currencySymbol: '$',
    };
    expect(toNegativeAmount(amount)).toStrictEqual({
      amount: -100,
      amountFormatted: '-1.00',
      currency: 'usd',
      currencySymbol: '$',
    });
  });

  it('retains negative amounts', () => {
    const amount = {
      amount: -100,
      amountFormatted: '-1.00',
      currency: 'usd',
      currencySymbol: '$',
    };
    expect(toNegativeAmount(amount)).toStrictEqual({
      amount: -100,
      amountFormatted: '-1.00',
      currency: 'usd',
      currencySymbol: '$',
    });
  });
});
