import * as stylex from '@stylexjs/stylex';

import { Badge } from '../../../components/badge';
import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { Dialog } from '../../../components/dialog';
import { Field } from '../../../components/field';
import { Flow } from '../../../components/flow';
import { Input } from '../../../components/input';
import { Otp } from '../../../components/otp';
import { Spinner } from '../../../components/spinner';
import { Text } from '../../../components/text';
import { fill, useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { CopyField } from './access-connection-setup.view';
import type { AccessPolicyFormController } from './access-policy-form.controller';
import { styles } from './organization-profile-access-panel.styles';

export function AddDomainDialog({ controller }: { controller: AccessPolicyFormController }) {
  const setup = useMessages('organizationProfile').access.setup;
  const m = useMessages('organizationProfile').access.policy;
  const { open, form, onOpenChange } = controller.addDomain;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
    >
      <Dialog.Popup variant='card'>
        <Card.Root
          size='md'
          renderBranding={false}
        >
          <Card.Header>
            <Card.Title>{m.addDomainTitle}</Card.Title>
            <Card.Description>{m.addDomainDescription}</Card.Description>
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
            <Field.Root invalid={form.fields.domain.feedback?.type === 'error'}>
              <Field.Label>{m.domainLabel}</Field.Label>
              <Input
                placeholder={m.domainPlaceholder}
                {...form.register('domain')}
              />
              <Field.Feedback feedback={form.fields.domain.feedback} />
            </Field.Root>
          </Card.Content>
          <Card.Actions>
            <Dialog.Close
              render={
                <Button
                  type='button'
                  variant='outline'
                  color='neutral'
                />
              }
            >
              {setup.cancel}
            </Dialog.Close>
            <SubmitButton
              form={form.id}
              isPending={form.isSubmitting}
              disabled={!form.canSubmit}
              focusableWhenDisabled
            >
              {m.addDomain}
            </SubmitButton>
          </Card.Actions>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

export function VerifyOwnershipDialog({ controller }: { controller: AccessPolicyFormController }) {
  const m = useMessages('organizationProfile').access.policy;
  const { domain, challenge, isLoading, isAttempting, error, onClose, onAttempt } = controller.ownership;
  const verified = Boolean(challenge?.ownershipVerified);

  return (
    <Dialog.Root
      open={domain !== null}
      onOpenChange={next => {
        if (!next) {
          onClose();
        }
      }}
    >
      <Dialog.Popup variant='card'>
        <Card.Root
          size='md'
          renderBranding={false}
        >
          <Card.Header>
            <Card.Title>
              <span {...stylex.props(styles.row)}>
                <span>{domain ?? ''}</span>
                <Badge color={verified ? 'positive' : 'warning'}>{verified ? m.verified : m.unverified}</Badge>
              </span>
            </Card.Title>
            <Card.Description>{m.verifyOwnershipDescription}</Card.Description>
          </Card.Header>
          <Card.Banner
            role='alert'
            color='negative'
          >
            {error}
          </Card.Banner>
          <Card.Content>
            {isLoading ? (
              <div {...stylex.props(styles.loadingBox)}>
                <Spinner
                  size='md'
                  label={m.verifyOwnership}
                />
              </div>
            ) : challenge ? (
              <>
                <div {...stylex.props(styles.dnsRow)}>
                  <Text
                    size='xs'
                    color='foreground-secondary'
                    xstyle={styles.dnsLabel}
                  >
                    {m.dnsType}
                  </Text>
                  <Badge color='neutral'>{m.dnsTypeValue}</Badge>
                </div>
                {challenge.txtRecordName ? (
                  <CopyField
                    label={m.dnsHost}
                    value={challenge.txtRecordName}
                  />
                ) : null}
                {challenge.txtRecordValue ? (
                  <CopyField
                    label={m.dnsValue}
                    value={challenge.txtRecordValue}
                  />
                ) : null}
              </>
            ) : null}
          </Card.Content>
          <Card.Actions>
            <Button
              type='button'
              variant='outline'
              color='neutral'
              disabled={isAttempting}
              onClick={onClose}
            >
              {m.close}
            </Button>
            {!verified ? (
              <SubmitButton
                type='button'
                isPending={isAttempting}
                disabled={isLoading || !challenge}
                focusableWhenDisabled
                onClick={onAttempt}
              >
                {m.verify}
              </SubmitButton>
            ) : null}
          </Card.Actions>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

export function VerifyAssociationDialog({ controller }: { controller: AccessPolicyFormController }) {
  const setup = useMessages('organizationProfile').access.setup;
  const m = useMessages('organizationProfile').access.policy;
  const { domain, step, email, emailForm, codeForm, isResending, resendError, onClose, onBackToEmail, onResend } =
    controller.association;

  const isBusy = emailForm.isSubmitting || codeForm.isSubmitting || isResending;

  return (
    <Dialog.Root
      open={domain !== null}
      onOpenChange={next => {
        if (!next) {
          onClose();
        }
      }}
    >
      <Dialog.Popup variant='card'>
        <Card.Root
          size='md'
          renderBranding={false}
        >
          <Flow.Root
            value={step}
            direction={step === 'code' ? 1 : -1}
            state={{ domain, email }}
          >
            {current => (
              <>
                <Flow.Step ids={['email']}>
                  <Card.Header>
                    <Card.Title>{m.verifyAssociationTitle}</Card.Title>
                    <Card.Description>
                      {fill(m.verifyAssociationEmailDescription, { domain: current.domain ?? '' })}
                    </Card.Description>
                  </Card.Header>
                  <Card.Banner
                    role='alert'
                    color='negative'
                  >
                    {emailForm.error}
                  </Card.Banner>
                  <Card.Content
                    render={
                      <Form
                        id={emailForm.id}
                        onSubmit={emailForm.handleSubmit}
                      />
                    }
                  >
                    <Field.Root
                      disabled={isBusy}
                      invalid={emailForm.fields.email.feedback?.type === 'error'}
                    >
                      <Field.Label>{m.emailLabel}</Field.Label>
                      <Input
                        type='email'
                        placeholder={fill(m.emailPlaceholder, { domain: current.domain ?? '' })}
                        {...emailForm.register('email')}
                      />
                      <Field.Feedback feedback={emailForm.fields.email.feedback} />
                    </Field.Root>
                  </Card.Content>
                  <Card.Actions>
                    <Button
                      type='button'
                      variant='outline'
                      color='neutral'
                      disabled={isBusy}
                      onClick={onClose}
                    >
                      {setup.cancel}
                    </Button>
                    <SubmitButton
                      form={emailForm.id}
                      isPending={emailForm.isSubmitting}
                      disabled={!emailForm.canSubmit || isBusy}
                      focusableWhenDisabled
                    >
                      {m.sendCode}
                    </SubmitButton>
                  </Card.Actions>
                </Flow.Step>
                <Flow.Step ids={['code']}>
                  <Card.Header>
                    <Card.Title>{m.verifyAssociationTitle}</Card.Title>
                    <Card.Description>
                      {fill(m.verifyAssociationCodeDescription, { email: current.email })}
                    </Card.Description>
                  </Card.Header>
                  <Card.Banner
                    role='alert'
                    color='negative'
                  >
                    {codeForm.error ?? resendError}
                  </Card.Banner>
                  <Card.Content
                    render={
                      <Form
                        id={codeForm.id}
                        onSubmit={codeForm.handleSubmit}
                      />
                    }
                  >
                    <Field.Root
                      disabled={isBusy}
                      invalid={codeForm.fields.code.feedback?.type === 'error'}
                    >
                      <Field.Label>{m.verificationCodeLabel}</Field.Label>
                      <Otp {...codeForm.registerValue('code')} />
                      <Field.Feedback feedback={codeForm.fields.code.feedback} />
                    </Field.Root>
                    <div {...stylex.props(styles.row)}>
                      <Button
                        type='button'
                        size='sm'
                        variant='ghost'
                        color='neutral'
                        disabled={isBusy}
                        onClick={onResend}
                      >
                        {m.resendCode}
                      </Button>
                    </div>
                  </Card.Content>
                  <Card.Actions>
                    <Button
                      type='button'
                      variant='outline'
                      color='neutral'
                      disabled={isBusy}
                      onClick={onBackToEmail}
                    >
                      {setup.back}
                    </Button>
                    <SubmitButton
                      form={codeForm.id}
                      isPending={codeForm.isSubmitting}
                      disabled={!codeForm.canSubmit || isBusy}
                      focusableWhenDisabled
                    >
                      {m.verifyCode}
                    </SubmitButton>
                  </Card.Actions>
                </Flow.Step>
              </>
            )}
          </Flow.Root>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}
