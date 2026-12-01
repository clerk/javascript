import * as stylex from '@stylexjs/stylex';
import { useRef } from 'react';

import { Badge } from '../../../components/badge';
import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { CopyButton } from '../../../components/copy-button';
import type { DialogFocusTarget } from '../../../components/dialog';
import { Dialog } from '../../../components/dialog';
import { Field } from '../../../components/field';
import { Input } from '../../../components/input';
import { InputGroup } from '../../../components/input-group';
import { Spinner } from '../../../components/spinner';
import { Text } from '../../../components/text';
import { useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { truncationStyles } from '../../../styles/typography.styles';
import type { AddDomainController, DomainOwnershipController } from './access-domain.controller';
import { styles } from './organization-profile-access-panel.styles';

export function AccessAddDomainDialog({
  open,
  form,
  onOpenChange,
  finalFocus,
}: AddDomainController & { finalFocus?: DialogFocusTarget }) {
  const m = useMessages('organizationProfile').access.domains.addDialog;
  const input = useRef<HTMLInputElement | null>(null);
  const field = form.register('name');
  return (
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
    >
      <Dialog.Popup
        initialFocus={input}
        finalFocus={finalFocus}
      >
        <Card.Root
          elevation='overlay'
          renderBranding={false}
        >
          <Card.Header>
            <Card.Title>{m.title}</Card.Title>
            <Card.Description>{m.description}</Card.Description>
          </Card.Header>
          <Card.Banner
            role='alert'
            color='negative'
          >
            {form.error}
          </Card.Banner>
          <Card.Content
            render={
              <Form
                id={form.id}
                onSubmit={form.handleSubmit}
              />
            }
          >
            <Field.Root
              required
              disabled={form.isSubmitting}
              invalid={Boolean(form.fields.name.feedback)}
            >
              <Field.Label>{m.label}</Field.Label>
              <Input
                {...field}
                ref={element => {
                  field.ref(element);
                  input.current = element;
                }}
                autoComplete='off'
                data-1p-ignore
                placeholder={m.placeholder}
              />
              <Field.Message>
                <Field.Error>{form.fields.name.feedback?.message}</Field.Error>
              </Field.Message>
            </Field.Root>
          </Card.Content>
          <Card.Footer>
            <Dialog.Close
              disabled={form.isSubmitting}
              render={
                <Button
                  variant='outline'
                  color='neutral'
                >
                  {m.cancel}
                </Button>
              }
            />
            <SubmitButton
              form={form.id}
              isPending={form.isSubmitting}
              pendingLabel={m.submitting}
              disabled={!form.canSubmit}
              focusableWhenDisabled
            >
              {m.submit}
            </SubmitButton>
          </Card.Footer>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

export function AccessDomainOwnershipDialog({
  open,
  domain,
  isChecking,
  errorMessage,
  onOpenChange,
  finalFocus,
}: DomainOwnershipController & { finalFocus?: DialogFocusTarget }) {
  const m = useMessages('organizationProfile').access.domains.ownershipDialog;
  const verified = domain?.ownership.status === 'verified';
  return (
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
    >
      <Dialog.Popup finalFocus={finalFocus}>
        <Card.Root
          elevation='overlay'
          renderBranding={false}
        >
          {domain ? (
            <>
              <Card.Header>
                <Card.Title>
                  <span {...stylex.props(styles.inline)}>
                    {domain.name}
                    <Badge color={verified ? 'positive' : 'warning'}>{verified ? m.verified : m.unverified}</Badge>
                    {isChecking ? <Spinner aria-label={m.checking} /> : null}
                  </span>
                </Card.Title>
                <Card.Description>{verified ? m.verifiedDescription : m.description}</Card.Description>
              </Card.Header>
              <Card.Banner
                role='alert'
                color='negative'
              >
                {errorMessage}
              </Card.Banner>
              <Card.Content>
                <div {...stylex.props(styles.record)}>
                  <Text color='foreground-secondary'>{m.type}</Text>
                  <span>
                    <Badge>{domain.ownership.recordType}</Badge>
                  </span>
                  <Text color='foreground-secondary'>{m.host}</Text>
                  <span>
                    <Badge>{domain.ownership.recordHost}</Badge>
                  </span>
                </div>
                <InputGroup.Root>
                  <InputGroup.Input
                    value={domain.ownership.recordValue}
                    readOnly
                    aria-label={m.value}
                    xstyle={truncationStyles.singleLine}
                  />
                  <InputGroup.End>
                    <CopyButton
                      value={domain.ownership.recordValue}
                      label={m.copy}
                      copiedLabel={m.copied}
                    />
                  </InputGroup.End>
                </InputGroup.Root>
              </Card.Content>
              <Card.Footer>
                <Dialog.Close
                  render={
                    <Button
                      variant='outline'
                      color='neutral'
                      fullWidth
                    >
                      {m.close}
                    </Button>
                  }
                />
              </Card.Footer>
            </>
          ) : null}
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}
