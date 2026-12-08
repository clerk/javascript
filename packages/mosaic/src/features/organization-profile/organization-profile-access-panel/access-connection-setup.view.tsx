import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { useState } from 'react';

import { Badge } from '../../../components/badge';
import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { Dialog } from '../../../components/dialog';
import { EmptyState } from '../../../components/empty-state';
import { Flow } from '../../../components/flow';
import { Icon, IconFrame } from '../../../components/icon';
import { Link } from '../../../components/link';
import { Radio } from '../../../components/radio';
import { Section } from '../../../components/section';
import { Select } from '../../../components/select';
import { Separator } from '../../../components/separator';
import { Stepper } from '../../../components/stepper';
import { Table } from '../../../components/table';
import { Text } from '../../../components/text';
import { Checkmark } from '../../../icons/glyphs/checkmark';
import { Clipboard } from '../../../icons/glyphs/clipboard';
import { ExclamationCircle } from '../../../icons/glyphs/exclamation-circle';
import { RotateLeftRight } from '../../../icons/glyphs/rotate-left-right';
import { ShieldCheck } from '../../../icons/glyphs/shield-check';
import { rich, useLocale, useMessages } from '../../../localization';
import { AccessProviderIcon } from './access-connection-name.view';
import {
  connectionAttributes,
  directoryProviderLabel,
  formatRunTimestamp,
  ssoProviderLabel,
} from './access-connection-setup.utils';
import { styles } from './organization-profile-access-panel.styles';
import type {
  ConnectionTestRun,
  DirectorySyncProvider,
  OrganizationEnterpriseConnectionProvider,
} from './organization-profile-access-panel.types';

export {
  AttributesTable,
  CopyField,
  DirectoryCredentialsFields,
  DirectoryRoleMappingSection,
  FileField,
  SsoMetadataFields,
} from './access-connection-fields.view';

const SAML_PROVIDERS: readonly OrganizationEnterpriseConnectionProvider[] = [
  'saml_okta',
  'saml_microsoft',
  'saml_google',
  'saml_custom',
];
const OIDC_PROVIDERS: readonly OrganizationEnterpriseConnectionProvider[] = ['oidc_custom'];
const DIRECTORY_PROVIDERS: readonly DirectorySyncProvider[] = ['okta', 'entra', 'google', 'custom'];

export function SetupModalShell({
  open,
  title,
  error,
  stepIndex,
  stepTotal,
  isSaved,
  formId,
  pending,
  isSaving,
  canBack,
  canContinue,
  submitLabel,
  onOpenChange,
  onBack,
  onDone,
  children,
}: {
  open: boolean;
  title: string;
  error?: string;
  stepIndex: number;
  stepTotal: number;
  isSaved: boolean;
  formId: string;
  pending: boolean;
  isSaving: boolean;
  canBack: boolean;
  canContinue: boolean;
  submitLabel: string;
  onOpenChange: (open: boolean) => void;
  onBack?: () => void;
  onDone: () => void;
  children: ReactNode;
}) {
  const m = useMessages('organizationProfile').access.setup;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
    >
      <Dialog.Popup compactPlacement='center'>
        <Card.Root
          size='lg'
          renderBranding={false}
        >
          <Card.Header>
            <Card.Title>{title}</Card.Title>
          </Card.Header>
          <Card.Banner
            role='alert'
            color='negative'
          >
            {error}
          </Card.Banner>
          <Card.Content>{children}</Card.Content>
          <Card.Footer>
            {!isSaved ? (
              <Stepper
                value={stepIndex}
                max={stepTotal}
                label={m.stepLabel}
                countLabel={m.stepCount}
              />
            ) : null}
            <div {...stylex.props(styles.footerActions)}>
              {!isSaved && onBack ? (
                <Button
                  type='button'
                  fullWidth={false}
                  variant='outline'
                  color='neutral'
                  disabled={pending || !canBack}
                  onClick={onBack}
                >
                  {m.back}
                </Button>
              ) : null}
              {isSaved ? (
                <Button
                  type='button'
                  fullWidth={false}
                  onClick={onDone}
                >
                  {m.continue}
                </Button>
              ) : (
                <SubmitButton
                  fullWidth={false}
                  form={formId}
                  isPending={isSaving}
                  disabled={!canContinue}
                >
                  {submitLabel}
                </SubmitButton>
              )}
            </div>
          </Card.Footer>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

export function StepHeading({ title, description }: { title: string; description?: string }) {
  const focus = Flow.useFlowAutoFocus<HTMLHeadingElement>();
  return (
    <div {...stylex.props(styles.stepHeading)}>
      <Section.Title
        ref={focus}
        tabIndex={-1}
      >
        {title}
      </Section.Title>
      {description ? <Section.Description>{description}</Section.Description> : null}
    </div>
  );
}

export function SsoProviderStep({
  value,
  disabled,
  onChange,
}: {
  value: OrganizationEnterpriseConnectionProvider;
  disabled: boolean;
  onChange: (provider: OrganizationEnterpriseConnectionProvider) => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const renderCard = (provider: OrganizationEnterpriseConnectionProvider) => (
    <Radio.Card
      key={provider}
      value={provider}
    >
      <Radio.Media>
        <IconFrame
          filled={value !== provider}
          size='sm'
        >
          <AccessProviderIcon provider={provider} />
        </IconFrame>
      </Radio.Media>
      <Radio.Content>
        <Radio.Label>{ssoProviderLabel(provider, m.providers)}</Radio.Label>
      </Radio.Content>
    </Radio.Card>
  );

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading title={m.selectProvider} />
      <Radio.Group<OrganizationEnterpriseConnectionProvider>
        aria-label={m.selectProvider}
        layout='stack'
        value={value}
        disabled={disabled}
        onValueChange={next => {
          if (next) {
            onChange(next);
          }
        }}
      >
        <Radio.Section
          layout='grid'
          label={m.saml}
        >
          {SAML_PROVIDERS.map(renderCard)}
        </Radio.Section>
        <Radio.Section
          layout='grid'
          label={m.oidc}
        >
          {OIDC_PROVIDERS.map(renderCard)}
        </Radio.Section>
      </Radio.Group>
    </div>
  );
}

export function DirectoryProviderStep({
  value,
  disabled,
  onChange,
}: {
  value: DirectorySyncProvider;
  disabled: boolean;
  onChange: (provider: DirectorySyncProvider) => void;
}) {
  const m = useMessages('organizationProfile').access.setup;

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading title={m.selectProvider} />
      <Radio.Group<DirectorySyncProvider>
        aria-label={m.selectProvider}
        layout='grid'
        value={value}
        disabled={disabled}
        onValueChange={next => {
          if (next) {
            onChange(next);
          }
        }}
      >
        {DIRECTORY_PROVIDERS.map(provider => (
          <Radio.Card
            key={provider}
            value={provider}
          >
            <Radio.Media>
              <IconFrame
                filled={value !== provider}
                size='sm'
              >
                <AccessProviderIcon provider={provider} />
              </IconFrame>
            </Radio.Media>
            <Radio.Content>
              <Radio.Label>{directoryProviderLabel(provider, m.providers)}</Radio.Label>
            </Radio.Content>
          </Radio.Card>
        ))}
      </Radio.Group>
    </div>
  );
}

function CopyUrlButton({ value, disabled }: { value: string; disabled: boolean }) {
  const m = useMessages('organizationProfile').access.setup;
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!value) {
      return;
    }
    void navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
    });
  };

  return (
    <Button
      type='button'
      size='sm'
      variant='outline'
      color='neutral'
      disabled={disabled || !value}
      onClick={handleCopy}
    >
      <Icon glyph={copied ? Checkmark : Clipboard} />
      {copied ? m.copied : m.copyTestUrl}
    </Button>
  );
}

function testRunBadge(
  status: ConnectionTestRun['status'],
  m: { testRunPassed: string; testRunFailed: string; testRunPending: string },
): { color: 'positive' | 'negative' | 'neutral'; label: string } {
  switch (status) {
    case 'success':
      return { color: 'positive', label: m.testRunPassed };
    case 'failed':
      return { color: 'negative', label: m.testRunFailed };
    case 'pending':
      return { color: 'neutral', label: m.testRunPending };
  }
}

function testRunSummary(
  run: ConnectionTestRun,
  m: { testSuccessSummary: string; testFailedSummary: string; testPendingSummary: string },
): string {
  if (run.summary) {
    return run.summary;
  }
  switch (run.status) {
    case 'success':
      return m.testSuccessSummary;
    case 'failed':
      return m.testFailedSummary;
    case 'pending':
      return m.testPendingSummary;
  }
}

function RunLabelContent({ run }: { run: ConnectionTestRun }) {
  const m = useMessages('organizationProfile').access.setup;
  const locale = useLocale();
  const badge = testRunBadge(run.status, m);
  const summary = testRunSummary(run, m);
  const timestamp = formatRunTimestamp(run.createdAt, locale);

  return (
    <span {...stylex.props(styles.runOption)}>
      <Badge color={badge.color}>{badge.label}</Badge>
      <span>{summary}</span>
      {timestamp ? (
        <Text
          render={<span />}
          size='xs'
          color='foreground-secondary'
        >
          {timestamp}
        </Text>
      ) : null}
    </span>
  );
}

function TestRunResultDetail({
  run,
  kind,
  provider,
}: {
  run: ConnectionTestRun;
  kind: 'sso' | 'directory';
  provider: string;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const rows = connectionAttributes(kind, provider);
  const missingEmail =
    run.status === 'failed' && (run.errorCode === 'saml_user_attribute_missing' || (!run.errorCode && !run.email));
  const remediation = missingEmail
    ? [m.remediationMissingEmailOne, m.remediationMissingEmailTwo, m.remediationMissingEmailThree]
    : [m.remediationGenericOne, m.remediationGenericTwo, m.remediationGenericThree];

  return (
    <Section.Body>
      {run.status === 'failed' ? (
        <>
          <Section.Row>
            <Section.Label>{m.errorHeading}</Section.Label>
            <div {...stylex.props(styles.errorInline)}>
              <Text
                render={<span />}
                color='negative'
              >
                <Icon glyph={ExclamationCircle} />
              </Text>
              <Text size='sm'>{run.errorMessage ?? m.testError}</Text>
            </div>
          </Section.Row>
          <Section.Row>
            <Section.Label>{m.howToFix}</Section.Label>
            <Section.Description>{m.howToFixIntro}</Section.Description>
            <ol {...stylex.props(styles.instructionsList)}>
              {remediation.map(step => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </Section.Row>
        </>
      ) : null}
      <Section.Row>
        <Section.Label>{m.dataReceived}</Section.Label>
        <Table.Root aria-label={m.dataReceived}>
          <Table.Header>
            <Table.Column width='36%'>{m.fromIdp}</Table.Column>
            <Table.Column width='28%'>{m.mapsTo}</Table.Column>
            <Table.Column>{m.value}</Table.Column>
          </Table.Header>
          <Table.Body
            items={rows}
            itemToStringValue={item => item.name}
          >
            {item => {
              const received = run[item.field];
              const isMissingRequired = item.field === 'email' && !received && missingEmail;
              return (
                <Table.Row key={item.name}>
                  <Table.Cell>
                    {isMissingRequired ? (
                      <Text
                        render={<span />}
                        color='negative'
                      >
                        {m.nullValue}
                      </Text>
                    ) : (
                      item.name
                    )}
                  </Table.Cell>
                  <Table.Cell>{m[item.field]}</Table.Cell>
                  <Table.Cell>
                    {received ? (
                      received
                    ) : isMissingRequired ? (
                      <Text
                        render={<span />}
                        color='negative'
                      >
                        {m.notProvided}
                      </Text>
                    ) : (
                      <Text
                        render={<span />}
                        color='foreground-secondary'
                      >
                        {m.notProvided}
                      </Text>
                    )}
                  </Table.Cell>
                </Table.Row>
              );
            }}
          </Table.Body>
        </Table.Root>
      </Section.Row>
    </Section.Body>
  );
}

export function ConnectionTestPanel({
  kind,
  provider,
  testUrl,
  runs,
  selectedRunId,
  onSelectRun,
  onStartTest,
  isStartingTest = false,
  onRefresh,
  isRefreshing,
  pending,
  error,
}: {
  kind: 'sso' | 'directory';
  provider: string;
  testUrl?: string;
  runs: ConnectionTestRun[];
  selectedRunId: string | null;
  onSelectRun?: (runId: string) => void;
  onStartTest?: () => void;
  isStartingTest?: boolean;
  onRefresh: () => void;
  isRefreshing: boolean;
  pending: boolean;
  error?: string;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const selectedRun = runs.find(run => run.id === selectedRunId) ?? runs[0] ?? null;
  const runItems = runs.map(run => ({
    value: run.id,
    label: `${testRunBadge(run.status, m).label} ${testRunSummary(run, m)}`,
  }));

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading
        title={m.testTitle}
        description={kind === 'sso' ? m.testDescription : m.directoryTestDescription}
      />
      {kind === 'sso' ? (
        <div {...stylex.props(styles.row)}>
          {!testUrl && onStartTest ? (
            <SubmitButton
              type='button'
              size='sm'
              variant='outline'
              color='neutral'
              isPending={isStartingTest}
              disabled={pending}
              onClick={onStartTest}
            >
              {m.testConnectionAction}
            </SubmitButton>
          ) : (
            <>
              <CopyUrlButton
                value={testUrl ?? ''}
                disabled={pending}
              />
              {testUrl ? (
                <Link
                  href={testUrl}
                  target='_blank'
                  rel='noreferrer'
                  color='neutral'
                  size='sm'
                >
                  {m.openInNewTab}
                </Link>
              ) : null}
            </>
          )}
        </div>
      ) : null}
      <Separator />
      <div {...stylex.props(styles.rowBetween)}>
        <Section.Title>{m.yourTestResults}</Section.Title>
        <SubmitButton
          type='button'
          size='sm'
          variant='outline'
          color='neutral'
          isPending={isRefreshing}
          disabled={pending}
          onClick={onRefresh}
        >
          <Icon glyph={RotateLeftRight} />
          {m.refreshResults}
        </SubmitButton>
      </div>
      {error ? <Section.Error>{error}</Section.Error> : null}
      {runs.length > 0 && onSelectRun && selectedRun ? (
        <div {...stylex.props(styles.runSelect)}>
          <Select.Root
            value={selectedRun.id}
            items={runItems}
            onValueChange={next => {
              if (next) {
                onSelectRun(next);
              }
            }}
          >
            <Select.Trigger aria-label={m.testRunsLabel}>{() => <RunLabelContent run={selectedRun} />}</Select.Trigger>
            <Select.Popup>
              {runs.map(run => (
                <Select.Item
                  key={run.id}
                  value={run.id}
                  label={`${testRunBadge(run.status, m).label} ${testRunSummary(run, m)}`}
                >
                  <Select.Content>
                    <RunLabelContent run={run} />
                  </Select.Content>
                  <Select.ItemIndicator />
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Root>
        </div>
      ) : null}
      {!selectedRun || selectedRun.status === 'pending' ? (
        <Section.Description role='status'>
          {kind === 'sso' ? m.waitingForTest : m.waitingForDirectory}
        </Section.Description>
      ) : (
        <TestRunResultDetail
          run={selectedRun}
          kind={kind}
          provider={provider}
        />
      )}
    </div>
  );
}

const SAVED_DESCRIPTION_COMPONENTS = {
  strong: (text: ReactNode) => (
    <Text
      render={<span />}
      color='foreground'
    >
      {text}
    </Text>
  ),
};

export function SavedStep({ title }: { title: string }) {
  const m = useMessages('organizationProfile').access.setup;
  const focus = Flow.useFlowAutoFocus<HTMLDivElement>();

  return (
    <EmptyState.Root
      ref={focus}
      tabIndex={-1}
    >
      <EmptyState.Icon glyph={ShieldCheck} />
      <EmptyState.Label>{title}</EmptyState.Label>
      <EmptyState.Description>
        {rich(m.savedDescription, { components: SAVED_DESCRIPTION_COMPONENTS })}
      </EmptyState.Description>
    </EmptyState.Root>
  );
}
