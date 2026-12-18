import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { useState } from 'react';

import { Badge } from '../../../components/badge';
import { Banner } from '../../../components/banner';
import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { Dialog } from '../../../components/dialog';
import { EmptyState } from '../../../components/empty-state';
import { Flow } from '../../../components/flow';
import { Heading } from '../../../components/heading';
import { Icon, IconFrame } from '../../../components/icon';
import { Link } from '../../../components/link';
import { Radio } from '../../../components/radio';
import { Reveal } from '../../../components/reveal';
import { Section } from '../../../components/section';
import { Select } from '../../../components/select';
import { Separator } from '../../../components/separator';
import { Span } from '../../../components/span';
import { Spinner } from '../../../components/spinner';
import { Stepper } from '../../../components/stepper';
import { Table } from '../../../components/table';
import { Text } from '../../../components/text';
import { Checkmark } from '../../../icons/glyphs/checkmark';
import { ChevronDown } from '../../../icons/glyphs/chevron-down';
import { Clipboard } from '../../../icons/glyphs/clipboard';
import { RotateLeftRight } from '../../../icons/glyphs/rotate-left-right';
import { ShieldCheck } from '../../../icons/glyphs/shield-check';
import { fill, rich, useLocale, useMessages } from '../../../localization';
import {
  colors,
  sizes as typographySizes,
  styles as typographyStyles,
  tabularNumbersStyle,
} from '../../../styles/typography.styles';
import { AccessProviderIcon } from './access-connection-name.view';
import {
  connectionAttributes,
  directoryProviderLabel,
  formatProvisionedTimestamp,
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
      <Dialog.Popup
        height={560}
        compactPlacement='center'
      >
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
          <Card.Content xstyle={isSaved ? styles.savedContent : undefined}>{children}</Card.Content>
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
                  {m.done}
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
      <Heading
        ref={focus}
        size='sm'
        tabIndex={-1}
      >
        {title}
      </Heading>
      {description ? (
        <Text
          size='xs'
          color='foreground-secondary'
        >
          {description}
        </Text>
      ) : null}
    </div>
  );
}

export function ProviderSummaryCard({
  provider,
  label,
  action,
}: {
  provider: string;
  label: string;
  action?: ReactNode;
}) {
  return (
    <Section.Body>
      <Section.Row>
        <Section.Item>
          <IconFrame
            filled
            size='sm'
            xstyle={styles.providerIconFrame}
          >
            <AccessProviderIcon provider={provider} />
          </IconFrame>
          <Section.Content>
            <Section.Label>{label}</Section.Label>
          </Section.Content>
          {action ? <Section.Actions>{action}</Section.Actions> : null}
        </Section.Item>
      </Section.Row>
    </Section.Body>
  );
}

export function ProviderInstructionsCard({
  provider,
  instructions,
}: {
  provider: string;
  instructions: readonly string[];
}) {
  const m = useMessages('organizationProfile').access.setup;
  const [open, setOpen] = useState(false);

  return (
    <Section.Body xstyle={styles.providerCardBody}>
      <Button
        type='button'
        variant='ghost'
        color='neutral'
        aria-expanded={open}
        xstyle={styles.instructionsTrigger}
        onClick={() => setOpen(current => !current)}
      >
        <span {...stylex.props(styles.instructionsHeader)}>
          <IconFrame
            filled
            size='sm'
            xstyle={styles.providerIconFrame}
          >
            <AccessProviderIcon provider={provider} />
          </IconFrame>
          <span>{m.viewInstructions}</span>
        </span>
        <Icon
          glyph={ChevronDown}
          xstyle={[styles.instructionsChevron, open && styles.instructionsChevronOpen]}
        />
      </Button>
      <Reveal open={open}>
        <div {...stylex.props(styles.instructionsBody)}>
          <ol
            {...stylex.props(
              typographyStyles.base,
              typographySizes.sm,
              colors['foreground-secondary'],
              styles.instructionsList,
            )}
          >
            {instructions.map(step => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </Reveal>
    </Section.Body>
  );
}

function ProvisioningRunStatus({
  run,
  error,
  isRefreshing,
  onRefresh,
}: {
  run: ConnectionTestRun | null;
  error?: string;
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  const access = useMessages('organizationProfile').access;
  const m = access.setup;
  const locale = useLocale();

  if (error || run?.status === 'failed') {
    return (
      <Banner.Root
        color='negative'
        role='alert'
      >
        <Banner.Content>
          <Banner.Label>{error ?? run?.errorMessage ?? m.testError}</Banner.Label>
        </Banner.Content>
        <Banner.Actions>
          <SubmitButton
            type='button'
            size='sm'
            variant='outline'
            color='neutral'
            isPending={isRefreshing}
            onClick={onRefresh}
          >
            {access.retry}
          </SubmitButton>
        </Banner.Actions>
      </Banner.Root>
    );
  }

  if (run?.status === 'success') {
    const fullName = [run.firstName, run.lastName].filter(Boolean).join(' ');
    const timestamp = formatProvisionedTimestamp(run.userProvisionedAt ?? run.createdAt, locale);
    const active = run.userActive !== false;

    return (
      <Section.Body>
        <Section.Row>
          <Section.Item>
            <Section.Content>
              <Section.Label>{run.email ?? fullName}</Section.Label>
              {run.email && fullName ? <Section.Description>{fullName}</Section.Description> : null}
            </Section.Content>
            <div {...stylex.props(styles.provisioningMeta)}>
              {timestamp ? (
                <Text
                  render={<span />}
                  size='sm'
                  color='foreground-secondary'
                  xstyle={tabularNumbersStyle.enabled}
                >
                  {timestamp}
                </Text>
              ) : null}
              <Badge color={active ? 'positive' : 'neutral'}>{active ? access.active : access.inactive}</Badge>
            </div>
          </Section.Item>
        </Section.Row>
      </Section.Body>
    );
  }

  return (
    <Section.Body>
      <div
        role='status'
        {...stylex.props(styles.provisioningWaiting)}
      >
        <Spinner
          size='sm'
          label={m.waitingForUsers}
        />
        <Text
          size='xs'
          color='foreground-secondary'
        >
          {m.waitingForUsers}
        </Text>
      </div>
    </Section.Body>
  );
}

export function DirectoryProvisioningTestCard({
  provider,
  run,
  error,
  isRefreshing,
  onRefresh,
}: {
  provider: DirectorySyncProvider;
  run: ConnectionTestRun | null;
  error?: string;
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const providerName = directoryProviderLabel(provider, m.providers);

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading
        title={m.testProvisioningTitle}
        description={fill(m.testProvisioningDescription, { provider: providerName })}
      />
      <ProvisioningRunStatus
        run={run}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={onRefresh}
      />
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

function RunLabelContent({ run }: { run: ConnectionTestRun }) {
  const m = useMessages('organizationProfile').access.setup;
  const locale = useLocale();
  const badge = testRunBadge(run.status, m);
  const timestamp = formatRunTimestamp(run.createdAt, locale);

  return (
    <span {...stylex.props(styles.runOption)}>
      {timestamp ? (
        <Text
          render={<span />}
          size='sm'
          color='foreground-secondary'
        >
          {timestamp}
        </Text>
      ) : null}
      <Badge color={badge.color}>{badge.label}</Badge>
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
  const errorLabel = run.errorTitle ?? run.errorMessage ?? m.testError;
  const errorDetail =
    run.errorTitle && run.errorMessage && run.errorTitle !== run.errorMessage ? run.errorMessage : null;

  return (
    <>
      {run.status === 'failed' ? (
        <Banner.Root
          color='negative'
          role='alert'
        >
          <Banner.Content>
            <Banner.Label>{errorLabel}</Banner.Label>
            {errorDetail ? <Banner.Description>{errorDetail}</Banner.Description> : null}
            <Banner.Description>{m.howToFixIntro}</Banner.Description>
            <ol
              {...stylex.props(
                typographyStyles.base,
                typographySizes.sm,
                colors['foreground-secondary'],
                styles.instructionsList,
              )}
            >
              {remediation.map(step => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </Banner.Content>
        </Banner.Root>
      ) : null}
      <Section.Group aria-label={m.dataReceived}>
        <Section.Header>
          <Section.Content>
            <Section.Label>{m.dataReceived}</Section.Label>
          </Section.Content>
        </Section.Header>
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
              const received = item.field === 'username' ? undefined : run[item.field];
              const isMissingRequired = item.field === 'email' && !received && missingEmail;
              return (
                <Table.Row key={item.name}>
                  <Table.Cell>{isMissingRequired ? <Span color='negative'>{m.nullValue}</Span> : item.name}</Table.Cell>
                  <Table.Cell>{m[item.field]}</Table.Cell>
                  <Table.Cell>
                    {received ? (
                      received
                    ) : isMissingRequired ? (
                      <Span color='negative'>{m.notProvided}</Span>
                    ) : (
                      <Span color='foreground-secondary'>{m.notProvided}</Span>
                    )}
                  </Table.Cell>
                </Table.Row>
              );
            }}
          </Table.Body>
        </Table.Root>
      </Section.Group>
    </>
  );
}

export function ConnectionTestPanel({
  kind,
  provider,
  headerVariant = 'step',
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
  headerVariant?: 'step' | 'section';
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
  const locale = useLocale();
  const selectedRun = runs.find(run => run.id === selectedRunId) ?? runs[0] ?? null;
  const description = kind === 'sso' ? m.testDescription : m.directoryTestDescription;
  const runItems = runs.map(run => {
    const badge = testRunBadge(run.status, m);
    const timestamp = formatRunTimestamp(run.createdAt, locale);
    return {
      value: run.id,
      label: timestamp ? `${timestamp} ${badge.label}` : badge.label,
    };
  });

  const body = (
    <>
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
        <Heading size='sm'>{m.yourTestResults}</Heading>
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
      {error ? (
        <Banner.Root
          color='negative'
          role='alert'
        >
          <Banner.Content>
            <Banner.Label>{error}</Banner.Label>
          </Banner.Content>
        </Banner.Root>
      ) : null}
      {runs.length > 0 && onSelectRun && selectedRun ? (
        <Select.Root
          value={selectedRun.id}
          items={runItems}
          onValueChange={next => {
            if (next) {
              onSelectRun(next);
            }
          }}
        >
          <Select.Trigger
            aria-label={m.testRunsLabel}
            xstyle={styles.runSelect}
          >
            {() => <RunLabelContent run={selectedRun} />}
          </Select.Trigger>
          <Select.Popup>
            {runs.map((run, index) => (
              <Select.Item
                key={run.id}
                value={run.id}
                label={runItems[index]?.label ?? testRunBadge(run.status, m).label}
              >
                <Select.Content>
                  <RunLabelContent run={run} />
                </Select.Content>
                <Select.ItemIndicator />
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
      ) : null}
      {!selectedRun || selectedRun.status === 'pending' ? (
        <Banner.Root
          color='neutral'
          role='status'
        >
          <Banner.Content>
            <Banner.Label>{kind === 'sso' ? m.waitingForTest : m.waitingForDirectory}</Banner.Label>
          </Banner.Content>
        </Banner.Root>
      ) : (
        <TestRunResultDetail
          run={selectedRun}
          kind={kind}
          provider={provider}
        />
      )}
    </>
  );

  if (headerVariant === 'section') {
    return (
      <Section.Group>
        <Section.Header>
          <Section.Content>
            <Section.Title>{m.testTitle}</Section.Title>
            <Section.Description>{description}</Section.Description>
          </Section.Content>
        </Section.Header>
        <div {...stylex.props(styles.stepStack)}>{body}</div>
      </Section.Group>
    );
  }

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading
        title={m.testTitle}
        description={description}
      />
      {body}
    </div>
  );
}

const SAVED_DESCRIPTION_COMPONENTS = {
  strong: (text: ReactNode) => <Span color='foreground'>{text}</Span>,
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
