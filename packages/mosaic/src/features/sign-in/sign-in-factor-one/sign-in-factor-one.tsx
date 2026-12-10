import { useMergeRefs } from '@floating-ui/react';

import { AuthIdentityPreview } from '../../../blocks/auth';
import { SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { Field } from '../../../components/field';
import { PasswordInput } from '../../../components/password-input';
import { useMessages } from '../../../localization';
import { useFlowAutoFocus } from '../../../primitives/flow/flow-step-context';
import { Form } from '../../../primitives/form';
import type { SignInFactorOneViewProps } from '../sign-in.types';
import type { SignInFactorOneScreen } from './sign-in-factor-one.controller';
import { useSignInFactorOneController } from './sign-in-factor-one.controller';

export function SignInFactorOne(props: SignInFactorOneScreen) {
  return <SignInFactorOneView {...useSignInFactorOneController(props)} />;
}

export function SignInFactorOneView({
  identifier,
  form,
  isPending,
  globalErrorMessage,
  onEditIdentifier,
}: SignInFactorOneViewProps) {
  const m = useMessages('signIn');
  const { ref: fieldRef, ...password } = form.register('password');
  const ref = useMergeRefs<HTMLElement>([fieldRef, useFlowAutoFocus<HTMLInputElement>()]);
  const { feedback } = form.fields.password;

  return (
    <>
      <Card.Header>
        <Card.Title>{m.password.title}</Card.Title>
        <Card.Description>{m.password.description}</Card.Description>
        <AuthIdentityPreview
          identifier={identifier}
          editLabel={m.password.editIdentifier}
          disabled={isPending}
          onEdit={onEditIdentifier}
        />
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {globalErrorMessage}
      </Card.Banner>
      <Card.Content>
        <Form
          id={form.id}
          onSubmit={form.handleSubmit}
        >
          <Field.Root
            required
            invalid={feedback?.type === 'error'}
            disabled={isPending}
            focusableWhenDisabled
          >
            <Field.Header>
              <Field.Label>{m.password.label}</Field.Label>
            </Field.Header>
            <PasswordInput
              ref={ref}
              autoComplete='current-password'
              placeholder={m.password.placeholder}
              {...password}
              showPasswordLabel={m.showPassword}
              hidePasswordLabel={m.hidePassword}
            />
            <Field.Feedback feedback={feedback} />
          </Field.Root>
        </Form>
      </Card.Content>
      <Card.Actions>
        <SubmitButton
          form={form.id}
          isPending={isPending}
          pendingLabel={m.verifying}
        >
          {m.continue}
        </SubmitButton>
      </Card.Actions>
    </>
  );
}
