import type { Ref } from 'react';

import type { IconProps } from '../../components/icon';
import { Icon, IconFrame } from '../../components/icon';
import { Item } from '../../components/item';
import { Spinner } from '../../components/spinner';
import { ChevronRight } from '../../icons/glyphs/chevron-right';
import { rtl } from '../../styles/rtl.styles';

export interface VerificationMethod {
  id: string;
  label: string;
  description?: string;
  icon: IconProps['glyph'];
}

interface VerificationMethodListProps {
  methods: readonly VerificationMethod[];
  pendingMethodId?: string;
  /** Announces the pending method's spinner. Without it the spinner is decorative. */
  pendingLabel?: string;
  disabled: boolean;
  onSelect: (methodId: string) => void;
  firstMethodRef?: Ref<HTMLDivElement>;
}

export function VerificationMethodList({
  methods,
  pendingMethodId,
  pendingLabel,
  disabled,
  onSelect,
  firstMethodRef,
}: VerificationMethodListProps) {
  return (
    <Item.Group>
      {methods.map((method, index) => (
        <Item.Root
          key={method.id}
          ref={index === 0 ? firstMethodRef : undefined}
          render={
            <button
              type='button'
              disabled={disabled}
              onClick={() => onSelect(method.id)}
            />
          }
        >
          <Item.Media>
            <IconFrame
              filled
              bordered={false}
            >
              <Icon glyph={method.icon} />
            </IconFrame>
          </Item.Media>
          <Item.Content>
            <Item.Label>{method.label}</Item.Label>
            {method.description ? <Item.Description>{method.description}</Item.Description> : null}
          </Item.Content>
          <Item.Actions>
            {pendingMethodId === method.id ? (
              <Spinner
                size='sm'
                label={pendingLabel}
              />
            ) : (
              <Icon
                glyph={ChevronRight}
                xstyle={rtl.mirror}
              />
            )}
          </Item.Actions>
        </Item.Root>
      ))}
    </Item.Group>
  );
}
