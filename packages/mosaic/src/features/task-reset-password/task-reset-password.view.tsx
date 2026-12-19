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
import { styles } from './task-reset-password.styles';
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
  isPending: boolean;
  /** Another action on the card runs, such as signing out. */
  isDisabled: boolean;
  onSubmit: UseFormResult<TaskResetPasswordValues>['handleSubmit'];
  passwordFeedback?: FieldFeedback;
  reverification: ReverificationController;
  signOut: TaskResetPasswordSignOutProps;
}

export function TaskResetPasswordView({ renderBranding, applicationLogo, ...props }: TaskResetPasswordViewProps) {
  return (
    <Card.Root
      align='center'
      renderBranding={renderBranding}
    >
      {applicationLogo ? <ApplicationLogo {...applicationLogo} /> : null}
      <TaskResetPasswordSteps {...props} />
    </Card.Root>
  );
}

export type TaskResetPasswordStepsProps = Omit<TaskResetPasswordViewProps, 'renderBranding' | 'applicationLogo'>;

/** The task's steps and its sign-out footer, without the card, for a flow that draws the task in its own card. */
export function TaskResetPasswordSteps(props: TaskResetPasswordStepsProps) {
  return (
    <>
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
    </>
  );
}

function ResetStep({
  form,
  isPending,
  isDisabled,
  onSubmit,
  identifier,
  passwordFeedback,
}: TaskResetPasswordStepsProps) {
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
            onSubmit={onSubmit}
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
          isPending={isPending || isDisabled}
          advisoryFeedback={passwordFeedback}
          autoFocus
        />
        <PasswordField
          form={form}
          name='confirmPassword'
          label={m.confirmPasswordLabel}
          isPending={isPending || isDisabled}
        />
        <Field.Root
          orientation='horizontal'
          disabled={isPending || isDisabled}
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
          isPending={isPending}
          disabled={!form.canSubmit || isDisabled}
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
  isPending,
  advisoryFeedback,
  autoFocus = false,
}: {
  form: UseFormResult<TaskResetPasswordValues>;
  name: 'newPassword' | 'confirmPassword';
  label: string;
  isPending: boolean;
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
        xstyle={styles.footerText}
      >
        {errorMessage ?? (identifier ? fill(m.signedInAs, { identifier }) : null)}{' '}
        <Button
          type='button'
          variant='link'
          size='sm'
          disabled={isDisabled}
          focusableWhenDisabled
          onClick={onSignOut}
        >
          {m.action}
        </Button>
      </Text>
    </Card.Footer>
  );
}
