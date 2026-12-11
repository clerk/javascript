import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { bindCreateFixtures } from '@/test/create-fixtures';

import { usePlansContext } from '../Plans';

const { createFixtures } = bindCreateFixtures('UserProfile');

describe('usePlansContext revalidateAll', () => {
  it('revalidates the credit balance so the next-payment overview uses the post-checkout balance (#11221)', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.withUser({ email_addresses: ['test@clerk.com'] });
      f.withBilling();
    });

    fixtures.clerk.billing.getPlans.mockRejectedValue(null);
    fixtures.clerk.billing.getStatements.mockRejectedValue(null);
    fixtures.clerk.user.getPaymentMethods.mockRejectedValue(null);
    fixtures.clerk.billing.getSubscription.mockResolvedValue({
      id: 'sub_top',
      status: 'active',
      activeAt: new Date('2021-01-01'),
      createdAt: new Date('2021-01-01'),
      nextPayment: null,
      pastDueAt: null,
      updatedAt: null,
      subscriptionItems: [],
      pathRoot: '',
      reload: vi.fn(),
    });
    fixtures.clerk.billing.getCreditBalance.mockResolvedValue({
      balance: {
        amount: 161,
        amountFormatted: '1.61',
        currency: 'USD',
        currencySymbol: '$',
      },
    });

    const { result } = renderHook(() => usePlansContext(), { wrapper });

    await waitFor(() => {
      expect(fixtures.clerk.billing.getCreditBalance).toHaveBeenCalled();
    });
    const callsBeforeRevalidate = fixtures.clerk.billing.getCreditBalance.mock.calls.length;

    await act(() => {
      result.current.revalidateAll();
    });

    await waitFor(() => {
      expect(fixtures.clerk.billing.getCreditBalance.mock.calls.length).toBeGreaterThan(callsBeforeRevalidate);
    });
  });
});
