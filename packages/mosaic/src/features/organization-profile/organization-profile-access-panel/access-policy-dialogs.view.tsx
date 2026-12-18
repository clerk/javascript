import * as stylex from '@stylexjs/stylex';

import { Badge } from '../../../components/badge';
import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { CopyButton } from '../../../components/copy-button';
import { Dialog } from '../../../components/dialog';
import { Field } from '../../../components/field';
import { Flow } from '../../../components/flow';
import { Input } from '../../../components/input';
import { InputGroup } from '../../../components/input-group';
import { Otp } from '../../../components/otp';
import { Spinner } from '../../../components/spinner';
import { Text } from '../../../components/text';
import { fill, useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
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

function OwnershipChallengeBody({
  domain,
  challenge,
}: {
  domain: string;
  challenge: NonNullable<AccessPolicyFormController['ownership']['challenge']>;
}) {
  const setup = useMessages('organizationProfile').access.setup;
  const m = useMessages('organizationProfile').access.policy;
  const verified = challenge.ownershipVerified;

  return (
    <div {...stylex.props(styles.stepStack)}>
      <div {...stylex.props(styles.stepHeading)}>
        <div {...stylex.props(styles.ownershipStatusRow)}>
          {!verified ? (
            <Spinner
              size='sm'
              label={m.verifyOwnership}
            />
          ) : null}
          <Text
            render={<span />}
            size='sm'
            xstyle={styles.ownershipDomainName}
          >
            {domain}
          </Text>
          <Badge color={verified ? 'positive' : 'warning'}>{verified ? m.verified : m.unverified}</Badge>
        </div>
        <Text
          size='sm'
          color='foreground-secondary'
        >
          {m.verifyOwnershipDescription}
        </Text>
      </div>
      <div {...stylex.props(styles.dnsRows)}>
        <div {...stylex.props(styles.dnsRow)}>
          <Text
            size='xs'
            xstyle={styles.dnsLabel}
          >
            {m.dnsType}
          </Text>
          <Badge color='neutral'>{m.dnsTypeValue}</Badge>
        </div>
        {challenge.txtRecordName ? (
          <div {...stylex.props(styles.dnsRow)}>
            <Text
              size='xs'
              xstyle={styles.dnsLabel}
            >
              {m.dnsHost}
            </Text>
            <Badge color='neutral'>{challenge.txtRecordName}</Badge>
          </div>
        ) : null}
      </div>
      {challenge.txtRecordValue ? (
        <InputGroup.Root>
          <InputGroup.Input
            aria-label={m.dnsValue}
            readOnly
            value={challenge.txtRecordValue}
          />
          <InputGroup.End>
            <CopyButton
              value={challenge.txtRecordValue}
              label={setup.copy}
              copiedLabel={setup.copied}
            />
          </InputGroup.End>
        </InputGroup.Root>
      ) : null}
    </div>
  );
}

export function VerifyOwnershipDialog({ controller }: { controller: AccessPolicyFormController }) {
  const m = useMessages('organizationProfile').access.policy;
  const { domain, challenge, isLoading, canClose, error, onClose } = controller.ownership;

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
            <Card.Title>{m.verifyOwnershipTitle}</Card.Title>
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
              <OwnershipChallengeBody
                domain={domain ?? ''}
                challenge={challenge}
              />
            ) : null}
          </Card.Content>
          <Card.Actions>
            <Button
              type='button'
              fullWidth
              variant='outline'
              color='neutral'
              disabled={!canClose}
              onClick={onClose}
            >
              {m.close}
            </Button>
          </Card.Actions>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

export function VerifyAssociationDialog({ controller }: { controller: AccessPolicyFormController }) {
  const setup = useMessages('organizationProfile').access.setup;
  const m = useMessages('organizationProfile').access.policy;
  const { domain, step, email, emailForm, codeForm, isBusy, canClose, resendError, onClose, onBackToEmail, onResend } =
    controller.association;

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
                      disabled={!canClose}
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
