import type { ReactElement } from 'react';

import { Panel } from '../../components/panel';
import { useMessages } from '../../localization';
import { themeProps } from '../../props';
import type {
  UserProfileBillingHistoryItem,
  UserProfileBillingHistoryPagination,
} from './user-profile-billing-history-section/user-profile-billing-history-section.view';
import { UserProfileBillingHistorySectionView } from './user-profile-billing-history-section/user-profile-billing-history-section.view';
import type { UserProfilePaymentMethod } from './user-profile-payment-methods-section/user-profile-payment-methods-section.view';
import { UserProfilePaymentMethodsSectionView } from './user-profile-payment-methods-section/user-profile-payment-methods-section.view';
import type { UserProfileSubscription } from './user-profile-subscription-section/user-profile-subscription-section.view';
import { UserProfileSubscriptionSectionView } from './user-profile-subscription-section/user-profile-subscription-section.view';

export type {
  UserProfileBillingHistoryItem,
  UserProfileBillingHistoryPagination,
  UserProfilePaymentMethod,
  UserProfileSubscription,
};

export interface UserProfileBillingPanelViewProps {
  subscription: UserProfileSubscription;
  paymentMethods: UserProfilePaymentMethod[];
  historyItems: UserProfileBillingHistoryItem[];
  historyPagination?: UserProfileBillingHistoryPagination;
  onChangePlan?: () => void;
  onAddPaymentMethod?: () => void;
  onMakeDefaultPaymentMethod?: (id: string) => void;
  onRemovePaymentMethod?: (id: string) => void;
  onBillingHistoryPageChange?: (page: number) => void;
  onBillingHistoryPageSizeChange?: (pageSize: number) => void;
  onViewInvoice?: (id: string) => void;
}

export function UserProfileBillingPanelView({
  subscription,
  paymentMethods,
  historyItems,
  historyPagination,
  onChangePlan,
  onAddPaymentMethod,
  onMakeDefaultPaymentMethod,
  onRemovePaymentMethod,
  onBillingHistoryPageChange,
  onBillingHistoryPageSizeChange,
  onViewInvoice,
}: UserProfileBillingPanelViewProps): ReactElement {
  const m = useMessages('userProfile');
  return (
    <Panel.Root render={<div {...themeProps('user-profile-billing-panel')} />}>
      <Panel.Body>
        <Panel.Title>{m.pages.billing}</Panel.Title>
        <Panel.Sections>
          <UserProfileSubscriptionSectionView
            subscription={subscription}
            onChangePlan={onChangePlan}
          />
          <UserProfilePaymentMethodsSectionView
            paymentMethods={paymentMethods}
            onAdd={onAddPaymentMethod}
            onMakeDefault={onMakeDefaultPaymentMethod}
            onRemove={onRemovePaymentMethod}
          />
          <UserProfileBillingHistorySectionView
            items={historyItems}
            pagination={historyPagination}
            onPageChange={onBillingHistoryPageChange}
            onPageSizeChange={onBillingHistoryPageSizeChange}
            onView={onViewInvoice}
          />
        </Panel.Sections>
      </Panel.Body>
    </Panel.Root>
  );
}
