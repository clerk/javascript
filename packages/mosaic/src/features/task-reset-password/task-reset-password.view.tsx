import { useMergeRefs } from '@floating-ui/react';
import { useState } from 'react';

import { ApplicationLogo, type ApplicationLogoProps } from '../../blocks/application-logo';
import { Button, SubmitButton } from '../../components/button';
import { Card } from '../../components/card';
import { Checkbox } from '../../components/checkbox';
import { Field } from '../../components/field';
import { Flow } from '../../components/flow';
import type { FieldFeedback, UseFormResult } from '../../components/form';
import { PasswordInput } from '../../components/password-input';
import { Text } from '../../components/text';
import { fill, useMessages } from '../../localization';
import { useFlowAutoFocus } from '../../primitives/flow/flow-step-context';
import { Form } from '../../primitives/form';
import type { ReverificationController } from '../reverification';
import { Reverification } from '../reverification';
import { styles } from '../task-choose-organization/task-choose-organization.styles';
import type { TaskResetPasswordStep, TaskResetPasswordValues } from './task-reset-password.types';

export interface TaskResetPasswordSignOutProps {
  onSignOut: () => void;
  isDisabled: boolean;
  errorMessage?: string;
}

export interface TaskResetPasswordViewProps {
  step: TaskResetPasswordStep;
  renderBranding: boolean;
  applicationLogo?: ApplicationLogoProps;
  identifier?: string;
  form: UseFormResult<TaskResetPasswordValues>;
  passwordFeedback?: FieldFeedback;
  reverification: ReverificationController;
  signOut: TaskResetPasswordSignOutProps;
}

export function TaskResetPasswordView(props: TaskResetPasswordViewProps) {
  return (
    <Card.Root
      density='relaxed'
      renderBranding={props.renderBranding}
    >
      {props.applicationLogo ? <ApplicationLogo {...props.applicationLogo} /> : null}
      <Flow.Root
        value={props.step}
        direction={props.step === 'verify' ? 1 : -1}
        state={props}
      >
        {current => (
          <>
            <Flow.Step ids={['reset']}>
              <ResetStep {...current} />
            </Flow.Step>
            <Flow.Step ids={['verify']}>
              <ReverifyStep controller={current.reverification} />
            </Flow.Step>
          </>
        )}
      </Flow.Root>
      <SignOutFooter
        identifier={props.identifier}
        {...props.signOut}
      />
    </Card.Root>
  );
}

function ResetStep({ form, identifier, passwordFeedback }: TaskResetPasswordViewProps) {
  const m = useMessages('taskResetPassword');

  return (
    <>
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
        <input
          readOnly
          hidden
          name='identifier'
          autoComplete='username'
          value={identifier ?? ''}
        />
        <PasswordField
          form={form}
          name='newPassword'
          label={m.newPasswordLabel}
          advisoryFeedback={passwordFeedback}
          autoFocus
        />
        <PasswordField
          form={form}
          name='confirmPassword'
          label={m.confirmPasswordLabel}
        />
        <Field.Root
          orientation='horizontal'
          disabled={form.isSubmitting}
        >
          <Checkbox
            checked={form.values.signOutOfOtherSessions}
            onChange={event => form.setValue('signOutOfOtherSessions', event.target.checked)}
          />
          <Field.Content>
            <Field.Label>{m.signOutOfOtherSessionsLabel}</Field.Label>
          </Field.Content>
        </Field.Root>
      </Card.Content>
      <Card.Actions>
        <SubmitButton
          form={form.id}
          isPending={form.isSubmitting}
          disabled={!form.canSubmit}
          focusableWhenDisabled
          pendingLabel={m.pending}
        >
          {m.submit}
        </SubmitButton>
      </Card.Actions>
    </>
  );
}

function PasswordField({
  form,
  name,
  label,
  advisoryFeedback,
  autoFocus = false,
}: {
  form: UseFormResult<TaskResetPasswordValues>;
  name: 'newPassword' | 'confirmPassword';
  label: string;
  advisoryFeedback?: FieldFeedback;
  autoFocus?: boolean;
}) {
  const m = useMessages('taskResetPassword');
  const [focused, setFocused] = useState(false);
  const { feedback } = form.fields[name];
  const message = feedback?.type === 'error' ? feedback : (advisoryFeedback ?? feedback);
  const feedbackType = message?.type === 'info' && !focused ? 'error' : message?.type;
  const { ref, ...control } = form.register(name);
  const flowAutoFocusRef = useFlowAutoFocus<HTMLInputElement>();
  const mergedRef = useMergeRefs<HTMLElement>([ref, autoFocus ? flowAutoFocusRef : undefined]);

  return (
    <Field.Root
      disabled={form.isSubmitting}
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

function ReverifyStep({ controller }: { controller: ReverificationController }) {
  const focusRef = useFlowAutoFocus<HTMLElement>();

  return (
    <Reverification
      controller={controller}
      initialFocusRef={focusRef}
    />
  );
}

function SignOutFooter({
  identifier,
  onSignOut,
  isDisabled,
  errorMessage,
}: TaskResetPasswordSignOutProps & { identifier?: string }) {
  const m = useMessages('taskResetPassword').signOut;

  return (
    <Card.Footer xstyle={styles.footer}>
      <Text
        color={errorMessage ? 'negative' : 'foreground-secondary'}
        role={errorMessage ? 'alert' : undefined}
        xstyle={styles.signOut}
      >
        {errorMessage ??
          (identifier ? (
            <Text
              render={<span />}
              xstyle={styles.identifier}
            >
              {fill(m.signedInAs, { identifier })}
            </Text>
          ) : null)}
        <Button
          type='button'
          variant='link'
          size='sm'
          disabled={isDisabled}
          focusableWhenDisabled
          xstyle={styles.signOutAction}
          onClick={onSignOut}
        >
          {m.action}
        </Button>
      </Text>
    </Card.Footer>
  );
}
