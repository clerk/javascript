import * as stylex from '@stylexjs/stylex';
import { useId } from 'react';

import { ApplicationLogo } from '../../blocks/application-logo';
import { Button, SubmitButton } from '../../components/button';
import { Card } from '../../components/card';
import { Field } from '../../components/field';
import { Flow } from '../../components/flow';
import { Otp } from '../../components/otp';
import { scrollAreaViewport } from '../../components/scroll-area';
import { Text } from '../../components/text';
import { fill } from '../../localization';
import { useFlowAutoFocus } from '../../primitives/flow/flow-step-context';
import { Form } from '../../primitives/form';
import { mergeStyleProps, themeProps } from '../../props';
import { reset } from '../../styles/reset.styles';
import { styles as consentStyles } from '../oauth-consent/oauth-consent.styles';
import { ConsentLogos, OrganizationSelect } from '../oauth-consent/oauth-consent.view';
import { styles } from './oauth-device-verification.styles';
import type {
  OAuthDeviceVerificationConfirmation,
  OAuthDeviceVerificationOutcome,
  OAuthDeviceVerificationViewProps,
} from './oauth-device-verification.types';
import { USER_CODE_GROUP_LENGTH, USER_CODE_LENGTH } from './oauth-device-verification.utils';

const OUTCOMES = [
  'approved',
  'alreadyApproved',
  'denied',
  'alreadyDenied',
  'consumed',
  'alreadyDecided',
  'expired',
  'rateLimited',
  'error',
] as const satisfies readonly OAuthDeviceVerificationOutcome[];

export function OAuthDeviceVerificationView(props: OAuthDeviceVerificationViewProps) {
  return (
    <Card.Root
      align='center'
      renderBranding={props.renderBranding}
    >
      <Flow.Root
        value={props.step}
        direction={props.step === 'entry' ? -1 : 1}
        state={props}
      >
        {current => (
          <>
            <Flow.Step ids={['entry']}>
              <EntryStep {...current} />
            </Flow.Step>
            <Flow.Step ids={['confirmation']}>
              {current.confirmation ? (
                <ConfirmationStep
                  {...current}
                  confirmation={current.confirmation}
                />
              ) : null}
            </Flow.Step>
            <Flow.Step ids={OUTCOMES}>
              {current.step === 'entry' || current.step === 'confirmation' ? null : (
                <OutcomeStep
                  {...current}
                  outcome={current.step}
                />
              )}
            </Flow.Step>
          </>
        )}
      </Flow.Root>
    </Card.Root>
  );
}

function EntryStep({ messages, entry, applicationLogo }: OAuthDeviceVerificationViewProps) {
  const m = messages.entry;
  const focusRef = useFlowAutoFocus<HTMLInputElement>();

  return (
    <>
      {applicationLogo ? <ApplicationLogo {...applicationLogo} /> : null}
      <Card.Header>
        <Card.Title>{m.title}</Card.Title>
        <Card.Description>{m.description}</Card.Description>
      </Card.Header>
      <Card.Content
        render={
          <Form
            id={entry.formId}
            onSubmit={entry.onSubmit}
          />
        }
      >
        <Field.Root
          align='center'
          invalid={entry.errorMessage !== undefined}
          disabled={entry.isPending}
          focusableWhenDisabled
        >
          <Field.Label>{m.codeLabel}</Field.Label>
          <Otp
            ref={focusRef}
            length={USER_CODE_LENGTH}
            groupSize={USER_CODE_GROUP_LENGTH}
            pattern='alphanumeric'
            autoCapitalize='characters'
            value={entry.userCode}
            onValueChange={entry.onUserCodeChange}
          />
          <Field.Message>
            <Field.Error>{entry.errorMessage}</Field.Error>
          </Field.Message>
        </Field.Root>
      </Card.Content>
      <Card.Actions>
        <SubmitButton
          form={entry.formId}
          isPending={entry.isPending}
          pendingLabel={m.submitting}
        >
          {m.submit}
        </SubmitButton>
      </Card.Actions>
    </>
  );
}

function ConfirmationStep({
  messages,
  identifier,
  applicationName,
  applicationLogomarkUrl,
  applicationLogoUrl,
  confirmation,
}: OAuthDeviceVerificationViewProps & { confirmation: OAuthDeviceVerificationConfirmation }) {
  const m = messages.confirmation;
  const { oauthApplicationName, scopes, organizations, pendingDecision } = confirmation;
  const scopeListTitleId = useId();

  return (
    <>
      <ConsentLogos
        oauthApplicationName={oauthApplicationName}
        oauthApplicationLogoUrl={confirmation.oauthApplicationLogoUrl}
        applicationName={applicationName}
        applicationLogomarkUrl={applicationLogomarkUrl}
        applicationLogoUrl={applicationLogoUrl}
      />
      <Card.Header>
        <Card.Title>{fill(m.title, { oauthApplicationName })}</Card.Title>
        <Card.Description>{fill(m.description, { identifier })}</Card.Description>
      </Card.Header>
      <Card.Banner color='warning'>{m.warning}</Card.Banner>
      {organizations.length > 0 || scopes.length > 0 ? (
        <Card.Content>
          {organizations.length > 0 ? (
            <OrganizationSelect
              label={m.organizationLabel}
              organizations={organizations}
              organizationId={confirmation.organizationId}
              onOrganizationIdChange={confirmation.onOrganizationIdChange}
              disabled={pendingDecision !== undefined}
            />
          ) : null}
          {scopes.length > 0 ? (
            <div
              {...mergeStyleProps(themeProps('oauth-device-verification-scopes'), stylex.props(consentStyles.scopes))}
            >
              <Text
                id={scopeListTitleId}
                size='sm'
                xstyle={consentStyles.scopesTitle}
              >
                {fill(m.scopeListTitle, { oauthApplicationName })}
              </Text>
              <ul
                aria-labelledby={scopeListTitleId}
                {...stylex.props(reset.base, scrollAreaViewport(), consentStyles.scopeList)}
              >
                {scopes.map(item => (
                  <li
                    key={item.scope}
                    {...stylex.props(consentStyles.scopeRow)}
                  >
                    <Text size='sm'>{item.label}</Text>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card.Content>
      ) : null}
      <Card.Actions>
        <SubmitButton
          type='button'
          color='neutral'
          variant='outline'
          disabled={pendingDecision === 'approve'}
          isPending={pendingDecision === 'deny'}
          pendingLabel={m.denying}
          onClick={confirmation.onDeny}
        >
          {m.deny}
        </SubmitButton>
        <SubmitButton
          type='button'
          disabled={pendingDecision === 'deny'}
          isPending={pendingDecision === 'approve'}
          pendingLabel={m.approving}
          onClick={confirmation.onApprove}
        >
          {m.approve}
        </SubmitButton>
      </Card.Actions>
      {confirmation.hasOfflineAccess ? (
        <Card.Footer xstyle={styles.footer}>
          <Text xstyle={styles.footerText}>{m.offlineAccessNotice}</Text>
        </Card.Footer>
      ) : null}
    </>
  );
}

function OutcomeStep({
  messages,
  applicationLogo,
  outcome,
  onReset,
}: OAuthDeviceVerificationViewProps & { outcome: OAuthDeviceVerificationOutcome }) {
  const m = messages.outcome[outcome];
  const titleRef = useFlowAutoFocus<HTMLHeadingElement>();

  return (
    <>
      {applicationLogo ? <ApplicationLogo {...applicationLogo} /> : null}
      <Card.Header>
        <Card.Title
          ref={titleRef}
          tabIndex={-1}
        >
          {m.title}
        </Card.Title>
        <Card.Description>{m.description}</Card.Description>
      </Card.Header>
      {onReset ? (
        <Card.Actions>
          <Button onClick={onReset}>{messages.tryAnotherCode}</Button>
        </Card.Actions>
      ) : null}
    </>
  );
}
