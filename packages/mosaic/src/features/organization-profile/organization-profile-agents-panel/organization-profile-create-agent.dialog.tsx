import { useMergeRefs } from '@floating-ui/react';
import { useRef } from 'react';

import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { Dialog } from '../../../components/dialog';
import { Field } from '../../../components/field';
import { Input } from '../../../components/input';
import { useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import type { CreateAgentDialogProps } from './organization-profile-agents-panel.types';

export function OrganizationProfileCreateAgentDialog(props: CreateAgentDialogProps) {
  const m = useMessages('organizationProfile').agents.createDialog;
  const nameInput = useRef<HTMLInputElement>(null);
  const { form } = props;
  const { ref, ...nameControl } = form.register('name');
  const nameRef = useMergeRefs([ref, nameInput]);

  return (
    <Dialog.Root
      open={props.open}
      onOpenChange={props.onOpenChange}
    >
      <Dialog.Popup
        initialFocus={nameInput}
        finalFocus={props.finalFocus}
      >
        <Card.Root renderBranding={false}>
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
              focusableWhenDisabled
            >
              <Field.Label>{m.nameLabel}</Field.Label>
              <Input
                ref={nameRef}
                autoComplete='off'
                placeholder={m.namePlaceholder}
                {...nameControl}
              />
            </Field.Root>
          </Card.Content>
          <Card.Actions>
            <Button
              variant='outline'
              color='neutral'
              disabled={form.isSubmitting}
              onClick={() => props.onOpenChange(false)}
            >
              {m.cancel}
            </Button>
            <SubmitButton
              form={form.id}
              isPending={form.isSubmitting}
              disabled={!form.canSubmit}
              focusableWhenDisabled
            >
              {m.submit}
            </SubmitButton>
          </Card.Actions>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}
