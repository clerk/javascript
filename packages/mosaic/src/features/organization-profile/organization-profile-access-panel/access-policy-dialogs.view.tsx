import * as stylex from '@stylexjs/stylex';

import { Badge } from '../../../components/badge';
import { Banner } from '../../../components/banner';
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
      <Dialog.Popup compactPlacement='center'>
        <Card.Root
          size='md'
          renderBranding={false}
        >
          <Card.Header>
            <Card.Title>{m.addDomainTitle}</Card.Title>
            <Card.Description>{m.addDomainDescription}</Card.Description>
          </Card.Header>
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
          <Card.Footer>
            <div {...stylex.props(styles.footerActions)}>
              <Button
                type='button'
                fullWidth={false}
                variant='outline'
                color='neutral'
                onClick={() => onOpenChange(false)}
              >
                {setup.cancel}
              </Button>
              <SubmitButton
                fullWidth={false}
                form={form.id}
                isPending={form.isSubmitting}
                disabled={!form.canSubmit}
              >
                {m.addDomain}
              </SubmitButton>
            </div>
          </Card.Footer>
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
      <Dialog.Popup compactPlacement='center'>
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
          <Card.Content>
            {error ? (
              <Banner.Root
                color='negative'
                role='alert'
              >
                <Banner.Description>{error}</Banner.Description>
              </Banner.Root>
            ) : null}
            {isLoading ? (
              <div {...stylex.props(styles.loadingBox)}>
                <Spinner size='md' />
              </div>
            ) : challenge ? (
              <div {...stylex.props(styles.stepStack)}>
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
              </div>
            ) : null}
          </Card.Content>
          <Card.Footer>
            <div {...stylex.props(styles.footerActions)}>
              <Button
                type='button'
                fullWidth={false}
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
                  fullWidth={false}
                  isPending={isAttempting}
                  disabled={isLoading || !challenge}
                  onClick={onAttempt}
                >
                  {m.verify}
                </SubmitButton>
              ) : null}
            </div>
          </Card.Footer>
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
      <Dialog.Popup compactPlacement='center'>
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
                  <Card.Content
                    render={
                      <Form
                        id={emailForm.id}
                        onSubmit={emailForm.handleSubmit}
                      />
                    }
                  >
                    {emailForm.error ? (
                      <Banner.Root
                        color='negative'
                        role='alert'
                      >
                        <Banner.Description>{emailForm.error}</Banner.Description>
                      </Banner.Root>
                    ) : null}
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
                  <Card.Footer>
                    <div {...stylex.props(styles.footerActions)}>
                      <Button
                        type='button'
                        fullWidth={false}
                        variant='outline'
                        color='neutral'
                        disabled={isBusy}
                        onClick={onClose}
                      >
                        {setup.cancel}
                      </Button>
                      <SubmitButton
                        fullWidth={false}
                        form={emailForm.id}
                        isPending={emailForm.isSubmitting}
                        disabled={!emailForm.canSubmit || isBusy}
                      >
                        {m.sendCode}
                      </SubmitButton>
                    </div>
                  </Card.Footer>
                </Flow.Step>
                <Flow.Step ids={['code']}>
                  <Card.Header>
                    <Card.Title>{m.verifyAssociationTitle}</Card.Title>
                    <Card.Description>
                      {fill(m.verifyAssociationCodeDescription, { email: current.email })}
                    </Card.Description>
                  </Card.Header>
                  <Card.Content
                    render={
                      <Form
                        id={codeForm.id}
                        onSubmit={codeForm.handleSubmit}
                      />
                    }
                  >
                    {codeForm.error || resendError ? (
                      <Banner.Root
                        color='negative'
                        role='alert'
                      >
                        <Banner.Description>{codeForm.error ?? resendError}</Banner.Description>
                      </Banner.Root>
                    ) : null}
                    <Field.Root disabled={isBusy}>
                      <Field.Label>{m.verificationCodeLabel}</Field.Label>
                      <Otp {...codeForm.registerValue('code')} />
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
                  <Card.Footer>
                    <div {...stylex.props(styles.footerActions)}>
                      <Button
                        type='button'
                        fullWidth={false}
                        variant='outline'
                        color='neutral'
                        disabled={isBusy}
                        onClick={onBackToEmail}
                      >
                        {setup.back}
                      </Button>
                      <SubmitButton
                        fullWidth={false}
                        form={codeForm.id}
                        isPending={codeForm.isSubmitting}
                        disabled={!codeForm.canSubmit || isBusy}
                      >
                        {m.verifyCode}
                      </SubmitButton>
                    </div>
                  </Card.Footer>
                </Flow.Step>
              </>
            )}
          </Flow.Root>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}
