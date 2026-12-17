import { useMergeRefs } from '@floating-ui/react';

import { AuthIdentityPreview } from '../../../blocks/auth';
import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { Field } from '../../../components/field';
import { PasswordInput } from '../../../components/password-input';
import { useMessages } from '../../../localization';
import { useFlowAutoFocus } from '../../../primitives/flow/flow-step-context';
import { Form } from '../../../primitives/form';
import type { SignInFactorOnePasswordViewProps, SignInFactorOneScreen } from '../sign-in.types';
import { useSignInFactorOnePasswordController } from './sign-in-factor-one-password.controller';

export function SignInFactorOnePassword(props: SignInFactorOneScreen) {
  return <SignInFactorOnePasswordView {...useSignInFactorOnePasswordController(props)} />;
}

export function SignInFactorOnePasswordView({
  identifier,
  form,
  isPending,
  globalErrorMessage,
  onEditIdentifier,
  onUseAnotherMethod,
  onShowHelp,
  onForgotPassword,
}: SignInFactorOnePasswordViewProps) {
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
          editLabel={m.editIdentifier}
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
              {onForgotPassword ? (
                <Button
                  type='button'
                  size='sm'
                  variant='link'
                  disabled={isPending}
                  onClick={onForgotPassword}
                >
                  {m.password.forgotPassword}
                </Button>
              ) : null}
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
        {onUseAnotherMethod ? (
          <Button
            type='button'
            variant='outline'
            color='neutral'
            disabled={isPending}
            onClick={onUseAnotherMethod}
          >
            {m.useAnotherMethod}
          </Button>
        ) : null}
        {onShowHelp ? (
          <Button
            type='button'
            variant='outline'
            color='neutral'
            disabled={isPending}
            onClick={onShowHelp}
          >
            {m.alternativeMethods.helpLink}
          </Button>
        ) : null}
      </Card.Actions>
    </>
  );
}
