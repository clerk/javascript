import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, selectOption } from '../../../__tests__/testing';
import { MosaicProvider } from '../../../mosaic-provider';
import { UserProfileBillingPanelView } from '../user-profile-billing-panel.view';

const subscription = {
  planName: 'Basic Plan',
  priceLabel: '$12 / Month',
  totalDueLabel: '$12.00',
  renewsAtLabel: 'Renews Aug 26',
};

const paymentMethods = [
  {
    id: 'visa',
    label: 'Visa •••• 0644',
    expiryLabel: 'Expires 02/2029',
    isDefault: true,
  },
  {
    id: 'mastercard',
    label: 'Mastercard •••• 1212',
    expiryLabel: 'Expires 02/2029',
  },
];

const historyItems = [
  {
    id: 'stmt_202605_0644',
    dateLabel: 'May 26, 2026',
    invoiceLabel: 'stmt_202605_...us64a',
    amountLabel: '$25.00',
    statusLabel: 'Paid',
  },
];

async function renderView(overrides: Partial<React.ComponentProps<typeof UserProfileBillingPanelView>> = {}) {
  return render(
    <MosaicProvider>
      <UserProfileBillingPanelView
        historyItems={historyItems}
        paymentMethods={paymentMethods}
        subscription={subscription}
        {...overrides}
      />
    </MosaicProvider>,
  );
}

describe('UserProfileBillingPanelView', () => {
  it('localizes billing labels while retaining consumer data and interpolation', () => {
    render(
      <MosaicProvider
        localization={{
          overrides: {
            'userProfile.pages.billing': 'Facturation',
            'userProfile.paymentMethods.manage': 'Gérer {name}',
            'userProfile.billingHistory.page': 'Factures : page {page}',
            'userProfile.subscription.changePlan': 'Changer de forfait',
          },
        }}
      >
        <UserProfileBillingPanelView
          subscription={subscription}
          paymentMethods={paymentMethods}
          historyItems={historyItems}
          historyPagination={{ page: 2, pageCount: 3, pageSize: 10 }}
          onChangePlan={() => {}}
          onRemovePaymentMethod={() => {}}
        />
      </MosaicProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Facturation' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gérer Visa •••• 0644' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Factures : page 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Changer de forfait' })).toBeInTheDocument();
    expect(screen.getByText('Basic Plan')).toBeInTheDocument();
  });

  it('composes subscription, payment methods, and billing history', async () => {
    await renderView();

    expect(screen.getByRole('heading', { level: 2, name: 'Billing' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Subscription' })).toBeInTheDocument();
    expect(query.group('Payment methods')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Payment methods' })).toBeInTheDocument();
    expect(query.text('Basic Plan')).toBeInTheDocument();
    expect(query.text('$12.00')).toBeInTheDocument();
    expect(query.text('Visa •••• 0644')).toBeInTheDocument();
    expect(query.text('Default')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'History' })).toBeInTheDocument();
    expect(query.text('May 26, 2026')).toBeInTheDocument();
    expect(query.text('Paid')).toBeInTheDocument();
  });

  it('forwards subscription and payment method actions', async () => {
    const onChangePlan = vi.fn();
    const onAdd = vi.fn();
    const onMakeDefault = vi.fn();
    const onRemove = vi.fn();
    const onViewInvoice = vi.fn();

    await renderView({
      onChangePlan,
      onAddPaymentMethod: onAdd,
      onMakeDefaultPaymentMethod: onMakeDefault,
      onRemovePaymentMethod: onRemove,
      onViewInvoice,
    });

    await click(query.button('Change plan'));
    await click(query.button('Add payment method'));
    await click(query.button('Manage Mastercard •••• 1212'));
    await click(query.menuitem('Make default'));
    await click(query.button('Manage Mastercard •••• 1212'));
    await click(query.menuitem('Remove payment method'));
    await click(query.button('View'));

    expect(onChangePlan).toHaveBeenCalledOnce();
    expect(onAdd).toHaveBeenCalledOnce();
    expect(onMakeDefault).toHaveBeenCalledWith('mastercard');
    expect(onRemove).toHaveBeenCalledWith('mastercard');
    expect(onViewInvoice).toHaveBeenCalledWith('stmt_202605_0644');
  });

  it('keeps an empty payment method list actionable', async () => {
    await renderView({ paymentMethods: [], onAddPaymentMethod: vi.fn() });

    expect(query.text('No payment methods added')).toBeInTheDocument();
    expect(query.button('Add payment method')).toBeInTheDocument();
  });

  it('forwards billing history pagination', async () => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();

    await renderView({
      historyPagination: { page: 2, pageCount: 3, pageSize: 10, pageSizeOptions: [10, 25] },
      onBillingHistoryPageChange: onPageChange,
      onBillingHistoryPageSizeChange: onPageSizeChange,
    });

    await click(query.button('Previous invoice page'));
    await click(query.button('Next invoice page'));
    await selectOption(query.combobox('Results per page'), '25');

    expect(onPageChange).toHaveBeenNthCalledWith(1, 1);
    expect(onPageChange).toHaveBeenNthCalledWith(2, 3);
    expect(onPageSizeChange).toHaveBeenCalledWith(25);
  });
});
