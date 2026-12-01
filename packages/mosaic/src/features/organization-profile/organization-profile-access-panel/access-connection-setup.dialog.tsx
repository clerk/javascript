import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { Badge } from '../../../components/badge';
import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { CopyButton } from '../../../components/copy-button';
import type { DialogFocusTarget } from '../../../components/dialog';
import { Dialog } from '../../../components/dialog';
import { Field } from '../../../components/field';
import { Flow } from '../../../components/flow';
import { Heading } from '../../../components/heading';
import { Icon, IconFrame } from '../../../components/icon';
import { Input } from '../../../components/input';
import { InputGroup } from '../../../components/input-group';
import { Link } from '../../../components/link';
import { Radio } from '../../../components/radio';
import { SegmentedControl } from '../../../components/segmented-control';
import { Select } from '../../../components/select';
import { Separator } from '../../../components/separator';
import { Stepper } from '../../../components/stepper';
import { Table } from '../../../components/table';
import { Text } from '../../../components/text';
import { ExclamationCircle } from '../../../icons/glyphs/exclamation-circle';
import { InformationCircle } from '../../../icons/glyphs/information-circle';
import { RotateAntiClockwise } from '../../../icons/glyphs/rotate-anti-clockwise';
import { ShieldCheck } from '../../../icons/glyphs/shield-check';
import { fill, rich, useLocale, useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { truncationStyles } from '../../../styles/typography.styles';
import { formatDate } from '../../../utils/format-date';
import { AccessConnectionLogo } from './access-connection-logo';
import type { ConnectionSetupConfigMode, ConnectionSetupController } from './access-connection-setup.controller';
import { styles } from './organization-profile-access-panel.styles';
import type {
  EnterpriseConnectionProtocol,
  EnterpriseConnectionProviderOption,
  EnterpriseConnectionTestRun,
} from './organization-profile-access-panel.types';
import type { ConnectionSetupStep } from './organization-profile-access-panel.utils';
import { attributeStatements, samlProviderCopy } from './organization-profile-access-panel.utils';

export interface AccessConnectionSetupDialogProps {
  open: boolean;
  finalFocus?: DialogFocusTarget;
  controller: ConnectionSetupController;
}

const PROTOCOLS: Record<ConnectionSetupController['kind'], readonly EnterpriseConnectionProtocol[]> = {
  sso: ['saml', 'oidc'],
  directory: ['scim'],
};

function renderStrong(children?: ReactNode) {
  return <strong>{children}</strong>;
}

const SETUP_STEPS: readonly (readonly [ConnectionSetupStep, (props: ConnectionSetupController) => ReactNode])[] = [
  ['provider', ProviderStep],
  ['createApp', CreateAppStep],
  ['attributes', AttributesStep],
  ['assign', AssignStep],
  ['configure', ConfigureStep],
  ['test', TestStep],
];

export function AccessConnectionSetupDialog({ open, finalFocus, controller }: AccessConnectionSetupDialogProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={controller.onOpenChange}
    >
      <Dialog.Popup finalFocus={finalFocus}>
        <Card.Root
          elevation='overlay'
          size='lg'
          renderBranding={false}
        >
          <Flow.Root
            value={controller.step}
            direction={controller.direction}
            state={controller}
          >
            {current => (
              <>
                {SETUP_STEPS.map(([id, Body]) => (
                  <Flow.Step
                    key={id}
                    ids={[id]}
                  >
                    <SetupScreen {...current}>
                      <Body {...current} />
                    </SetupScreen>
                  </Flow.Step>
                ))}
                <Flow.Step ids={['saved']}>
                  <SavedStep {...current} />
                </Flow.Step>
              </>
            )}
          </Flow.Root>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function SetupScreen({ children, ...current }: ConnectionSetupController & { children: ReactNode }) {
  const m = useMessages('organizationProfile').access.setup;
  return (
    <>
      <Card.Header>
        <Card.Title>{current.kind === 'sso' ? m.ssoTitle : m.directoryTitle}</Card.Title>
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {current.errorMessage}
      </Card.Banner>
      <Card.Content
        render={
          <Form
            id={current.form.id}
            onSubmit={current.onSubmit}
          />
        }
      >
        {children}
      </Card.Content>
      <Card.Footer>
        <Stepper
          value={current.stepNumber}
          max={current.stepCount}
          label={m.stepLabel}
          countLabel={m.stepCount}
          xstyle={styles.footerStepper}
        />
        <div {...stylex.props(styles.footerActions)}>
          {current.step === 'provider' ? (
            <Dialog.Close
              disabled={current.isPending}
              render={
                <Button
                  variant='outline'
                  color='neutral'
                >
                  {m.back}
                </Button>
              }
            />
          ) : (
            <Button
              variant='outline'
              color='neutral'
              disabled={current.isPending}
              onClick={current.onBack}
            >
              {m.back}
            </Button>
          )}
          <SubmitButton
            form={current.form.id}
            isPending={current.isPending}
            pendingLabel={m.continuing}
            disabled={!current.canContinue}
            focusableWhenDisabled
          >
            {m.continue}
          </SubmitButton>
        </div>
      </Card.Footer>
    </>
  );
}

function StepHeading({ title, description }: { title: ReactNode; description?: ReactNode }) {
  return (
    <div {...stylex.props(styles.tightStack)}>
      <Heading size='base'>{title}</Heading>
      {description ? <Text color='foreground-secondary'>{description}</Text> : null}
    </div>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const m = useMessages('organizationProfile').access.setup;
  return (
    <Field.Root>
      <Field.Label>{label}</Field.Label>
      <InputGroup.Root>
        <InputGroup.Input
          value={value}
          readOnly
          xstyle={truncationStyles.singleLine}
        />
        <InputGroup.End>
          <CopyButton
            value={value}
            label={fill(m.copy, { label })}
            copiedLabel={m.copied}
          />
        </InputGroup.End>
      </InputGroup.Root>
    </Field.Root>
  );
}

function ProviderStep({ kind, providers, form, onProviderChange, isPending }: ConnectionSetupController) {
  const m = useMessages('organizationProfile').access.setup.provider;
  const title = kind === 'sso' ? m.ssoTitle : m.directoryTitle;
  return (
    <div {...stylex.props(styles.stack)}>
      <StepHeading title={title} />
      <Radio.Group<string | null>
        aria-label={title}
        value={form.values.provider}
        onValueChange={provider => {
          if (provider !== null) {
            onProviderChange(provider);
          }
        }}
        disabled={isPending}
      >
        {PROTOCOLS[kind].map(protocol => (
          <ProviderSection
            key={protocol}
            label={m[protocol]}
            providers={providers.filter(option => option.protocol === protocol)}
          />
        ))}
      </Radio.Group>
    </div>
  );
}

function ProviderSection({ label, providers }: { label: string; providers: EnterpriseConnectionProviderOption[] }) {
  if (providers.length === 0) {
    return null;
  }
  return (
    <Radio.Section
      label={label}
      layout='grid'
    >
      {providers.map(option => (
        <Radio.Card
          key={option.provider}
          value={option.provider}
        >
          <Radio.Media>
            <AccessConnectionLogo
              name={option.name}
              logoPublicUrl={option.logoPublicUrl}
            />
          </Radio.Media>
          <Radio.Content>
            <Radio.Label>{option.name}</Radio.Label>
          </Radio.Content>
        </Radio.Card>
      ))}
    </Radio.Section>
  );
}

function CreateAppStep({ setup, provider }: ConnectionSetupController) {
  const m = useMessages('organizationProfile').access.setup;
  if (!setup || !provider) {
    return null;
  }
  if (setup.protocol === 'oidc') {
    return (
      <div {...stylex.props(styles.stack)}>
        <StepHeading
          title={m.createApp.oidcTitle}
          description={rich(m.createApp.oidcDescription, { components: { strong: renderStrong } })}
        />
        <CopyField
          label={m.createApp.redirectUri}
          value={setup.redirectUri}
        />
        <Text color='foreground-secondary'>{m.createApp.oidcComplete}</Text>
      </div>
    );
  }
  if (setup.protocol === 'scim') {
    return (
      <div {...stylex.props(styles.stack)}>
        <StepHeading
          title={m.createApp.scimTitle}
          description={rich(m.createApp.scimDescription, {
            values: { provider: provider.name },
            components: { strong: renderStrong },
          })}
        />
        <CopyField
          label={m.createApp.scimBaseUrl}
          value={setup.scimBaseUrl}
        />
        <CopyField
          label={m.createApp.scimToken}
          value={setup.scimToken}
        />
        <Text color='foreground-secondary'>{fill(m.createApp.scimTokenHint, { provider: provider.name })}</Text>
      </div>
    );
  }
  const copy = m.saml[samlProviderCopy(provider.provider)];
  return (
    <div {...stylex.props(styles.stack)}>
      <StepHeading
        title={m.createApp.samlTitle}
        description={rich(copy.createApp, { components: { strong: renderStrong } })}
      />
      <CopyField
        label={m.createApp.ssoUrl}
        value={setup.ssoUrl}
      />
      <CopyField
        label={m.createApp.audienceUri}
        value={setup.audienceUri}
      />
      <div {...stylex.props(styles.tightStack)}>
        <Heading
          size='sm'
          level={4}
        >
          {m.createApp.completeTitle}
        </Heading>
        <ul {...stylex.props(styles.list, styles.bullets)}>
          <Text render={<li />}>{rich(copy.completeFirst, { components: { strong: renderStrong } })}</Text>
          <Text render={<li />}>{rich(copy.completeSecond, { components: { strong: renderStrong } })}</Text>
        </ul>
      </div>
    </div>
  );
}

function AttributesStep({ kind, provider }: ConnectionSetupController) {
  const m = useMessages('organizationProfile').access.setup;
  if (!provider) {
    return null;
  }
  const statements = attributeStatements(kind, provider.provider);
  return (
    <div {...stylex.props(styles.stack)}>
      <StepHeading
        title={kind === 'sso' ? m.attributes.title : m.attributes.scimTitle}
        description={
          kind === 'sso'
            ? m.saml[samlProviderCopy(provider.provider)].attributes
            : fill(m.attributes.scimDescription, { provider: provider.name })
        }
      />
      <Table.Root
        layout='fixed'
        aria-label={m.attributes.label}
      >
        <Table.Header>
          <Table.Column>{m.attributes.name}</Table.Column>
          <Table.Column>{m.attributes.value}</Table.Column>
        </Table.Header>
        <Table.Body
          items={statements}
          itemToStringValue={statement => statement.name}
        >
          {statement => (
            <Table.Row>
              <Table.Cell>
                <span {...stylex.props(styles.inline)}>
                  <Text render={<span />}>{statement.name}</Text>
                  <Badge color={statement.required ? 'warning' : 'neutral'}>
                    {statement.required ? m.attributes.required : m.attributes.optional}
                  </Badge>
                </span>
              </Table.Cell>
              <Table.Cell>
                <InputGroup.Root size='sm'>
                  <InputGroup.Input
                    value={statement.value}
                    readOnly
                    aria-label={statement.name}
                    xstyle={truncationStyles.singleLine}
                  />
                  <InputGroup.End>
                    <CopyButton
                      value={statement.value}
                      label={fill(m.attributes.copy, { name: statement.name })}
                      copiedLabel={m.copied}
                    />
                  </InputGroup.End>
                </InputGroup.Root>
              </Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
    </div>
  );
}

function AssignStep({ kind, provider }: ConnectionSetupController) {
  const m = useMessages('organizationProfile').access.setup;
  if (!provider) {
    return null;
  }
  const values = { provider: provider.name };
  const copy = kind === 'sso' ? m.saml[samlProviderCopy(provider.provider)] : null;
  return (
    <div {...stylex.props(styles.stack)}>
      <StepHeading
        title={m.assign.title}
        description={copy ? copy.assign : fill(m.assign.scimDescription, values)}
      />
      <ol {...stylex.props(styles.list, styles.numbers)}>
        <Text render={<li />}>
          {copy ? rich(copy.assignFirst, { components: { strong: renderStrong } }) : fill(m.assign.scimFirst, values)}
        </Text>
        <Text render={<li />}>{copy ? copy.assignSecond : m.assign.scimSecond}</Text>
      </ol>
      <Text
        size='xs'
        color='foreground-secondary'
        xstyle={styles.tip}
      >
        <Icon glyph={InformationCircle} />
        {m.assign.tip}
      </Text>
    </div>
  );
}

function ConfigureStep({ form, provider, onConfigModeChange, isPending }: ConnectionSetupController) {
  const m = useMessages('organizationProfile').access.setup;
  if (!provider) {
    return null;
  }
  const values = { provider: provider.name };
  if (provider.protocol === 'oidc') {
    return (
      <div {...stylex.props(styles.stack)}>
        <StepHeading
          title={m.configure.oidcTitle}
          description={m.configure.oidcDescription}
        />
        <TextField
          form={form}
          name='discoveryUrl'
          label={m.configure.discoveryUrl}
          placeholder={m.configure.metadataPlaceholder}
          disabled={isPending}
        />
        <TextField
          form={form}
          name='clientId'
          label={m.configure.clientId}
          disabled={isPending}
        />
        <TextField
          form={form}
          name='clientSecret'
          label={m.configure.clientSecret}
          type='password'
          disabled={isPending}
        />
      </div>
    );
  }
  const mode = form.values.configMode;
  return (
    <div {...stylex.props(styles.stack)}>
      <SegmentedControl.Root<ConnectionSetupConfigMode>
        aria-label={m.configure.modeLabel}
        value={mode}
        onValueChange={onConfigModeChange}
        disabled={isPending}
      >
        <SegmentedControl.Item value='metadata'>{m.configure.metadata}</SegmentedControl.Item>
        <SegmentedControl.Item value='manual'>{m.configure.manual}</SegmentedControl.Item>
      </SegmentedControl.Root>
      {mode === 'metadata' ? (
        <>
          <StepHeading
            title={fill(m.configure.metadataTitle, values)}
            description={m.saml[samlProviderCopy(provider.provider)].metadata}
          />
          <TextField
            form={form}
            name='metadataUrl'
            label={m.configure.metadataUrl}
            placeholder={m.configure.metadataPlaceholder}
            disabled={isPending}
          />
        </>
      ) : (
        <>
          <StepHeading
            title={fill(m.configure.manualTitle, values)}
            description={fill(m.configure.manualDescription, values)}
          />
          <TextField
            form={form}
            name='idpSsoUrl'
            label={m.configure.idpSsoUrl}
            disabled={isPending}
          />
          <TextField
            form={form}
            name='idpEntityId'
            label={m.configure.idpEntityId}
            disabled={isPending}
          />
          <TextField
            form={form}
            name='idpCertificate'
            label={m.configure.idpCertificate}
            disabled={isPending}
          />
        </>
      )}
    </div>
  );
}

type ConfigureFieldName =
  | 'metadataUrl'
  | 'idpSsoUrl'
  | 'idpEntityId'
  | 'idpCertificate'
  | 'discoveryUrl'
  | 'clientId'
  | 'clientSecret';

function TextField({
  form,
  name,
  label,
  placeholder,
  type = 'text',
  disabled,
}: {
  form: ConnectionSetupController['form'];
  name: ConfigureFieldName;
  label: string;
  placeholder?: string;
  type?: 'text' | 'password';
  disabled: boolean;
}) {
  const feedback = form.fields[name].feedback;
  return (
    <Field.Root
      required
      disabled={disabled}
      invalid={Boolean(feedback)}
    >
      <Field.Label>{label}</Field.Label>
      <Input
        {...form.register(name)}
        type={type}
        autoComplete='off'
        data-1p-ignore
        placeholder={placeholder}
      />
      <Field.Message>
        <Field.Error>{feedback?.message}</Field.Error>
      </Field.Message>
    </Field.Root>
  );
}

function TestStep({
  kind,
  provider,
  setup,
  testRuns,
  selectedRun,
  isRefreshing,
  isPending,
  onRefresh,
  onSelectRun,
}: ConnectionSetupController) {
  const m = useMessages('organizationProfile').access.setup.test;
  const locale = useLocale();
  const testUrl = setup && setup.protocol !== 'scim' ? setup.testUrl : null;
  const runLabel = (run: EnterpriseConnectionTestRun) =>
    `${run.status === 'success' ? m.passed : m.failed} · ${run.summary} · ${formatDate(run.createdAt, locale)}`;
  return (
    <div {...stylex.props(styles.stack)}>
      <StepHeading
        title={kind === 'sso' ? m.ssoTitle : m.directoryTitle}
        description={
          kind === 'sso' ? m.ssoDescription : fill(m.directoryDescription, { provider: provider?.name ?? '' })
        }
      />
      {testUrl ? (
        <div {...stylex.props(styles.inline)}>
          <InputGroup.Root xstyle={styles.fill}>
            <InputGroup.Input
              value={testUrl}
              readOnly
              aria-label={m.copyUrl}
              xstyle={truncationStyles.singleLine}
            />
            <InputGroup.End>
              <CopyButton
                value={testUrl}
                label={m.copyUrl}
                copiedLabel={m.copied}
              />
            </InputGroup.End>
          </InputGroup.Root>
          <Link
            href={testUrl}
            target='_blank'
            rel='noreferrer'
            size='sm'
          >
            {m.openUrl}
          </Link>
        </div>
      ) : null}
      <Separator />
      <div {...stylex.props(styles.spread)}>
        <Heading
          size='sm'
          level={4}
        >
          {m.resultsTitle}
        </Heading>
        <SubmitButton
          type='button'
          variant='outline'
          color='neutral'
          size='sm'
          disabled={isPending}
          isPending={isRefreshing}
          pendingLabel={m.refreshing}
          onClick={onRefresh}
        >
          <Icon glyph={RotateAntiClockwise} />
          {m.refresh}
        </SubmitButton>
      </div>
      {selectedRun ? (
        <>
          <Field.Root>
            <Field.Label>{m.resultLabel}</Field.Label>
            <Select.Root
              items={testRuns.map(run => ({ value: run.id, label: runLabel(run) }))}
              value={selectedRun.id}
              onValueChange={runId => {
                if (runId !== null) {
                  onSelectRun(runId);
                }
              }}
            >
              <Select.Trigger xstyle={styles.resultSelect} />
              <Select.Popup />
            </Select.Root>
          </Field.Root>
          <TestRunResult run={selectedRun} />
        </>
      ) : (
        <Text color='foreground-secondary'>{m.noResults}</Text>
      )}
    </div>
  );
}

function TestRunResult({ run }: { run: EnterpriseConnectionTestRun }) {
  const m = useMessages('organizationProfile').access.setup.test;
  return (
    <div {...stylex.props(styles.result)}>
      <div {...stylex.props(styles.inline)}>
        <Badge color={run.status === 'success' ? 'positive' : 'negative'}>
          {run.status === 'success' ? m.passed : m.failed}
        </Badge>
        <Text render={<span />}>{run.summary}</Text>
      </div>
      {run.error ? (
        <>
          <div {...stylex.props(styles.tightStack)}>
            <Heading
              size='sm'
              level={5}
            >
              {m.errorTitle}
            </Heading>
            <Text
              color='negative'
              xstyle={styles.tip}
            >
              <Icon glyph={ExclamationCircle} />
              {run.error.message}
            </Text>
          </div>
          <Separator />
          <div {...stylex.props(styles.tightStack)}>
            <Heading
              size='sm'
              level={5}
            >
              {m.howToFix}
            </Heading>
            <Text color='foreground-secondary'>{m.howToFixDescription}</Text>
            <ol {...stylex.props(styles.list, styles.numbers)}>
              {run.error.steps.map(step => (
                <Text
                  key={step}
                  render={<li />}
                >
                  {step}
                </Text>
              ))}
            </ol>
            {run.error.documentationUrl ? (
              <Text>
                <Link
                  href={run.error.documentationUrl}
                  target='_blank'
                  rel='noreferrer'
                  size='sm'
                >
                  {m.viewDocs}
                </Link>
              </Text>
            ) : null}
          </div>
          <Separator />
        </>
      ) : null}
      <div {...stylex.props(styles.tightStack)}>
        <Heading
          size='sm'
          level={5}
        >
          {m.dataReceived}
        </Heading>
        <Table.Root
          layout='fixed'
          aria-label={m.dataLabel}
        >
          <Table.Header>
            <Table.Column>{m.from}</Table.Column>
            <Table.Column>{m.mapsTo}</Table.Column>
            <Table.Column>{m.value}</Table.Column>
          </Table.Header>
          <Table.Body
            items={run.attributes}
            itemToStringValue={attribute => attribute.target}
          >
            {attribute => (
              <Table.Row>
                <Table.Cell>
                  {attribute.source === null ? (
                    <Text
                      render={<span />}
                      xstyle={styles.missing}
                    >
                      {m.missing}
                    </Text>
                  ) : (
                    attribute.source
                  )}
                </Table.Cell>
                <Table.Cell>{attribute.target}</Table.Cell>
                <Table.Cell>
                  {attribute.value === null ? (
                    <Text
                      render={<span />}
                      xstyle={styles.missing}
                    >
                      {m.notProvided}
                    </Text>
                  ) : (
                    attribute.value
                  )}
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>
      </div>
    </div>
  );
}

function SavedStep({ kind, onDone }: ConnectionSetupController) {
  const m = useMessages('organizationProfile').access.setup;
  return (
    <>
      <Card.Header>
        <Card.Title>{kind === 'sso' ? m.ssoTitle : m.directoryTitle}</Card.Title>
      </Card.Header>
      <Card.Content>
        <div {...stylex.props(styles.saved)}>
          <IconFrame filled>
            <Icon glyph={ShieldCheck} />
          </IconFrame>
          <Heading size='base'>{kind === 'sso' ? m.saved.ssoTitle : m.saved.directoryTitle}</Heading>
          <Text color='foreground-secondary'>
            {rich(m.saved.description, { components: { strong: renderStrong } })}
          </Text>
        </div>
      </Card.Content>
      <Card.Footer>
        <div {...stylex.props(styles.footerActions)}>
          <Button onClick={onDone}>{m.saved.done}</Button>
        </div>
      </Card.Footer>
    </>
  );
}
