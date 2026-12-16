import type { ActionMenuAction } from '../../../components/action-menu';
import { ActionMenu } from '../../../components/action-menu';
import { Badge } from '../../../components/badge';
import { Button } from '../../../components/button';
import { Icon } from '../../../components/icon';
import { Section } from '../../../components/section';
import { CreditCard } from '../../../icons/glyphs/credit-card';
import { Plus } from '../../../icons/glyphs/plus';
import { fill, useMessages } from '../../../localization';
import { UserProfileProviderIcon } from '../user-profile-provider-icon';

export interface UserProfilePaymentMethod {
  id: string;
  label: string;
  expiryLabel?: string;
  isDefault?: boolean;
  isRemovable?: boolean;
}

export interface UserProfilePaymentMethodsSectionViewProps {
  paymentMethods: UserProfilePaymentMethod[];
  onAdd?: () => void;
  onMakeDefault?: (id: string) => void;
  onRemove?: (id: string) => void;
}

export function UserProfilePaymentMethodsSectionView({
  paymentMethods,
  onAdd,
  onMakeDefault,
  onRemove,
}: UserProfilePaymentMethodsSectionViewProps) {
  const m = useMessages('userProfile').paymentMethods;
  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Content>
            <Section.Title>{m.title}</Section.Title>
          </Section.Content>
          {onAdd ? (
            <Section.Actions>
              <Button
                aria-label={m.addLabel}
                color='neutral'
                size='sm'
                variant='outline'
                onClick={onAdd}
              >
                <Icon glyph={Plus} />
                {m.add}
              </Button>
            </Section.Actions>
          ) : null}
        </Section.Header>
        <Section.Body>
          <Section.Items>
            {paymentMethods.length > 0 ? (
              paymentMethods.map(paymentMethod => (
                <PaymentMethodItem
                  key={paymentMethod.id}
                  paymentMethod={paymentMethod}
                  onMakeDefault={onMakeDefault}
                  onRemove={onRemove}
                />
              ))
            ) : (
              <Section.Item>
                <Section.Content>
                  <Section.Description>{m.empty}</Section.Description>
                </Section.Content>
              </Section.Item>
            )}
          </Section.Items>
        </Section.Body>
      </Section.Group>
    </Section.Root>
  );
}

function PaymentMethodItem({
  paymentMethod,
  onMakeDefault,
  onRemove,
}: {
  paymentMethod: UserProfilePaymentMethod;
  onMakeDefault?: (id: string) => void;
  onRemove?: (id: string) => void;
}) {
  const m = useMessages('userProfile').paymentMethods;
  const actions: ActionMenuAction[] = [];

  if (!paymentMethod.isDefault && onMakeDefault) {
    actions.push({ label: m.makeDefault, onClick: () => onMakeDefault(paymentMethod.id) });
  }
  if (paymentMethod.isRemovable !== false && onRemove) {
    actions.push({ label: m.remove, color: 'negative', onClick: () => onRemove(paymentMethod.id) });
  }

  return (
    <Section.Item>
      <UserProfileProviderIcon glyph={CreditCard} />
      <Section.Content>
        <Section.Label>
          {paymentMethod.label} {paymentMethod.isDefault ? <Badge color='neutral'>{m.defaultBadge}</Badge> : null}
        </Section.Label>
        {paymentMethod.expiryLabel ? <Section.Description>{paymentMethod.expiryLabel}</Section.Description> : null}
      </Section.Content>
      <Section.Actions>
        <ActionMenu
          actions={actions}
          label={fill(m.manage, { name: paymentMethod.label })}
        />
      </Section.Actions>
    </Section.Item>
  );
}
