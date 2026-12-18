import { useMergeRefs } from '@floating-ui/react';
import { useState } from 'react';

import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { Checkbox } from '../../../components/checkbox';
import { Field } from '../../../components/field';
import type { FieldFeedback, UseFormResult } from '../../../components/form';
import { PasswordInput } from '../../../components/password-input';
import { useMessages } from '../../../localization';
import { useFlowAutoFocus } from '../../../primitives/flow/flow-step-context';
import { Form } from '../../../primitives/form';
import type {
  SignInResetPasswordScreen,
  SignInResetPasswordValues,
  SignInResetPasswordViewProps,
  SignInResetPasswordWaitingViewProps,
} from '../sign-in.types';
import { useSignInResetPasswordController } from './sign-in-reset-password.controller';

/**
 * The new password form, or, when it opens on a new password already set, the step that returns to the second factor
 * it waits on, since FAPI takes no other password then. It chooses once, so a form that sets the password stays a form
 * while the flow moves on.
 */
export function SignInResetPassword(props: SignInResetPasswordScreen) {
  const [waitsOnSecondFactor] = useState(props.resetPassword.waitsOnSecondFactor);
  return waitsOnSecondFactor ? (
    <SignInResetPasswordWaitingView
      isPending={props.isPending}
      globalErrorMessage={props.globalErrorMessage}
      onContinue={props.onContinue}
      onBack={props.onBack}
    />
  ) : (
    <SignInResetPasswordForm {...props} />
  );
}

function SignInResetPasswordForm(props: SignInResetPasswordScreen) {
  return <SignInResetPasswordView {...useSignInResetPasswordController(props)} />;
}

export function SignInResetPasswordWaitingView({
  isPending,
  globalErrorMessage,
  onContinue,
  onBack,
}: SignInResetPasswordWaitingViewProps) {
  const m = useMessages('signIn');
  const focusRef = useFlowAutoFocus<HTMLButtonElement>();

  return (
    <>
      <Card.Header>
        <Card.Title>{m.resetPassword.title}</Card.Title>
        <Card.Description>{m.resetPasswordMfa.notice}</Card.Description>
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {globalErrorMessage}
      </Card.Banner>
      <Card.Actions>
        <Button
          ref={focusRef}
          type='button'
          disabled={isPending}
          onClick={onContinue}
        >
          {m.continue}
        </Button>
        <Button
          type='button'
          variant='outline'
          color='neutral'
          disabled={isPending}
          onClick={onBack}
        >
          {m.back}
        </Button>
      </Card.Actions>
    </>
  );
}

export function SignInResetPasswordView({
  identifier,
  form,
  isPending,
  isRequired,
  globalErrorMessage,
  passwordFeedback,
  onBack,
}: SignInResetPasswordViewProps) {
  const m = useMessages('signIn');

  return (
    <>
      <Card.Header>
        <Card.Title>{m.resetPassword.title}</Card.Title>
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {globalErrorMessage}
      </Card.Banner>
      <Card.Content
        render={
          <Form
            id={form.id}
            onSubmit={form.handleSubmit}
          />
        }
      >
        <input
          readOnly
          hidden
          name='identifier'
          autoComplete='username'
          value={identifier}
        />
        <PasswordField
          form={form}
          name='password'
          label={m.resetPassword.passwordLabel}
          isPending={isPending}
          advisoryFeedback={passwordFeedback}
          autoFocus
        />
        <PasswordField
          form={form}
          name='confirmPassword'
          label={m.resetPassword.confirmPasswordLabel}
          isPending={isPending}
        />
        {isRequired ? null : (
          <Field.Root
            orientation='horizontal'
            disabled={isPending}
          >
            <Checkbox
              checked={form.values.signOutOfOtherSessions}
              onChange={event => form.setValue('signOutOfOtherSessions', event.target.checked)}
            />
            <Field.Content>
              <Field.Label>{m.resetPassword.signOutOfOtherSessions}</Field.Label>
            </Field.Content>
          </Field.Root>
        )}
      </Card.Content>
      <Card.Actions>
        <SubmitButton
          form={form.id}
          isPending={isPending}
          disabled={!form.canSubmit}
          focusableWhenDisabled
          pendingLabel={m.resetPassword.pending}
        >
          {m.resetPassword.submit}
        </SubmitButton>
        <Button
          type='button'
          variant='outline'
          color='neutral'
          disabled={isPending}
          onClick={onBack}
        >
          {m.back}
        </Button>
      </Card.Actions>
    </>
  );
}

// A copy of `PasswordField` in `task-reset-password.view.tsx`, with sign-in's value names and messages. Sign-up's
// details form and the user profile's password dialog each write the field out too. AGENTS.md (Reuse before you write)
// asks for one shared answer, and the field has no shared home yet.
function PasswordField({
  form,
  name,
  label,
  isPending,
  advisoryFeedback,
  autoFocus = false,
}: {
  form: UseFormResult<SignInResetPasswordValues>;
  name: 'password' | 'confirmPassword';
  label: string;
  isPending: boolean;
  advisoryFeedback?: FieldFeedback;
  autoFocus?: boolean;
}) {
  const m = useMessages('signIn');
  const [focused, setFocused] = useState(false);
  const { feedback } = form.fields[name];
  const message = feedback?.type === 'error' ? feedback : (advisoryFeedback ?? feedback);
  const feedbackType = message?.type === 'info' && !focused ? 'error' : message?.type;
  const { ref, ...control } = form.register(name);
  const flowAutoFocusRef = useFlowAutoFocus<HTMLInputElement>();
  const mergedRef = useMergeRefs<HTMLElement>([ref, autoFocus ? flowAutoFocusRef : undefined]);

  return (
    <Field.Root
      disabled={isPending}
      focusableWhenDisabled
      invalid={feedbackType === 'error'}
      required
    >
      <Field.Label>{label}</Field.Label>
      <PasswordInput
        ref={mergedRef}
        autoComplete='new-password'
        {...control}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          control.onBlur();
        }}
        showPasswordLabel={m.showPassword}
        hidePasswordLabel={m.hidePassword}
      />
      <Field.Feedback feedback={message && feedbackType ? { ...message, type: feedbackType } : undefined} />
    </Field.Root>
  );
}
