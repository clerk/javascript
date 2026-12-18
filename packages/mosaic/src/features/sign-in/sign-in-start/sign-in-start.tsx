import { useMergeRefs } from '@floating-ui/react';

import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { Field } from '../../../components/field';
import { Input } from '../../../components/input';
import { Separator } from '../../../components/separator';
import { Text } from '../../../components/text';
import { fill, useMessages } from '../../../localization';
import { useFlowAutoFocus } from '../../../primitives/flow/flow-step-context';
import { Form } from '../../../primitives/form';
import type { SignInStartViewProps } from '../sign-in.types';
import { SignInProviders } from '../sign-in-providers';
import type { SignInStartScreen } from './sign-in-start.controller';
import { useSignInStartController } from './sign-in-start.controller';

export function SignInStart(props: SignInStartScreen) {
  return <SignInStartView {...useSignInStartController(props)} />;
}

export function SignInStartView({
  applicationName,
  identifierField,
  form,
  isPending,
  isDisabled,
  providers,
  pendingProviderId,
  onSelectProvider,
  globalErrorMessage,
  onSignUp,
  onJoinWaitlist,
}: SignInStartViewProps) {
  const m = useMessages('signIn');
  const { ref: fieldRef, ...identifier } = form.register('identifier');
  const ref = useMergeRefs<HTMLElement>([fieldRef, useFlowAutoFocus<HTMLInputElement>()]);
  const { feedback } = form.fields.identifier;
  const copy = {
    email: { label: m.start.emailLabel, placeholder: m.start.emailPlaceholder },
    username: { label: m.start.usernameLabel, placeholder: m.start.usernamePlaceholder },
    'email-or-username': { label: m.start.emailOrUsernameLabel, placeholder: m.start.emailOrUsernamePlaceholder },
  }[identifierField];
  const prompts = [
    onSignUp && { text: m.start.signUpPrompt, link: m.start.signUpLink, onClick: onSignUp },
    onJoinWaitlist && { text: m.start.waitlistPrompt, link: m.start.waitlistLink, onClick: onJoinWaitlist },
  ];
  const prompt = prompts.find(candidate => candidate !== undefined);

  return (
    <>
      <Card.Header>
        <Card.Title>{fill(m.start.title, { applicationName })}</Card.Title>
        <Card.Description>{m.start.description}</Card.Description>
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {globalErrorMessage}
      </Card.Banner>
      <Card.Content>
        {providers.length > 0 ? (
          <>
            <SignInProviders
              providers={providers}
              pendingProviderId={pendingProviderId}
              isDisabled={isDisabled}
              onSelectProvider={onSelectProvider}
            />
            <Separator>{m.start.divider}</Separator>
          </>
        ) : null}
        <Form
          id={form.id}
          onSubmit={form.handleSubmit}
        >
          <Field.Root
            required
            invalid={feedback?.type === 'error'}
            disabled={isDisabled}
            focusableWhenDisabled
          >
            <Field.Header>
              <Field.Label>{copy.label}</Field.Label>
            </Field.Header>
            <Input
              ref={ref}
              type={identifierField === 'email' ? 'email' : 'text'}
              autoComplete={identifierField === 'email' ? 'email' : 'username'}
              placeholder={copy.placeholder}
              {...identifier}
            />
            <Field.Feedback feedback={feedback} />
          </Field.Root>
        </Form>
      </Card.Content>
      <Card.Actions>
        <SubmitButton
          form={form.id}
          isPending={isPending}
          disabled={isDisabled && !isPending}
          pendingLabel={m.verifying}
        >
          {m.continue}
        </SubmitButton>
      </Card.Actions>
      {prompt ? (
        <Card.Footer>
          <Text>
            {prompt.text}{' '}
            <Button
              type='button'
              size='sm'
              variant='link'
              disabled={isDisabled}
              onClick={prompt.onClick}
            >
              {prompt.link}
            </Button>
          </Text>
        </Card.Footer>
      ) : null}
    </>
  );
}
