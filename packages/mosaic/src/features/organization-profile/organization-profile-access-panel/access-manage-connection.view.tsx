import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { Confirmation } from '../../../blocks/confirmation';
import { Banner } from '../../../components/banner';
import { Button, SubmitButton } from '../../../components/button';
import { EmptyState } from '../../../components/empty-state';
import { Field } from '../../../components/field';
import { HeadingLevelProvider } from '../../../components/heading';
import { IconFrame } from '../../../components/icon';
import { Input } from '../../../components/input';
import { Panel } from '../../../components/panel';
import { Section } from '../../../components/section';
import { Separator } from '../../../components/separator';
import { Spinner } from '../../../components/spinner';
import { Switch } from '../../../components/switch';
import { ExclamationCircle } from '../../../icons/glyphs/exclamation-circle';
import { useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { themeProps } from '../../../props';
import { AccessProviderIcon } from './access-connection-name.view';
import { directoryProviderLabel, ssoProviderLabel } from './access-connection-setup.utils';
import {
  AttributesTable,
  ConnectionTestPanel,
  CopyField,
  DirectoryCredentialsFields,
  DirectoryRoleMappingSection,
  SsoMetadataFields,
  StepHeading,
} from './access-connection-setup.view';
import { useManageDirectoryController, useManageSsoController } from './access-manage-connection.controller';
import { styles } from './organization-profile-access-panel.styles';
import type {
  DirectoryManageModel,
  SsoManageConnection,
  SsoManageModel,
} from './organization-profile-access-panel.types';

function ProviderSummaryCard({ provider, label, action }: { provider: string; label: string; action?: ReactNode }) {
  return (
    <Section.Body>
      <Section.Row>
        <Section.Item>
          <Section.Media size='lg'>
            <IconFrame
              filled
              size='sm'
            >
              <AccessProviderIcon provider={provider} />
            </IconFrame>
          </Section.Media>
          <Section.Content>
            <Section.Label>{label}</Section.Label>
          </Section.Content>
          {action ? <Section.Actions>{action}</Section.Actions> : null}
        </Section.Item>
      </Section.Row>
    </Section.Body>
  );
}

export function AccessManageSsoView({
  connection,
  model,
  backLabel,
  onBack,
}: {
  connection: SsoManageConnection;
  model: SsoManageModel;
  backLabel?: string;
  onBack: () => void;
}) {
  const access = useMessages('organizationProfile').access;
  const m = access.setup;
  const controller = useManageSsoController({ connection, model, onBack });
  const { form, pending, isOidc } = controller;

  return (
    <Panel.Root
      back={{ label: backLabel ?? access.connections, onClick: onBack, disabled: pending }}
      render={<div {...themeProps('organization-profile-access-panel')} />}
    >
      <Panel.Body>
        <Panel.Title>{m.manageSsoTitle}</Panel.Title>
        <HeadingLevelProvider>
          <Form
            id={form.id}
            onSubmit={form.handleSubmit}
          >
            <div {...stylex.props(styles.stepStack)}>
              {controller.error ? (
                <Banner.Root
                  color='negative'
                  role='alert'
                >
                  <Banner.Content>
                    <Banner.Label>{controller.error}</Banner.Label>
                  </Banner.Content>
                </Banner.Root>
              ) : null}
              <ProviderSummaryCard
                provider={connection.provider}
                label={ssoProviderLabel(connection.provider, m.providers)}
                action={
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    color='neutral'
                    disabled={pending}
                    onClick={controller.toggleEditingSettings}
                  >
                    {controller.editingSettings ? m.done : m.edit}
                  </Button>
                }
              />
              <Field.Root
                orientation='horizontal'
                disabled={pending}
              >
                <Field.Label>{m.enabled}</Field.Label>
                <Switch
                  checked={form.values.active}
                  onChange={event => form.setValue('active', event.target.checked)}
                />
              </Field.Root>
              <Field.Root disabled={pending}>
                <Field.Label>{m.name}</Field.Label>
                <Input {...form.register('name')} />
              </Field.Root>
              {controller.editingSettings ? (
                <div {...stylex.props(styles.stepStack)}>
                  <SsoMetadataFields
                    form={{
                      id: form.id,
                      values: form.values,
                      register: name => form.register(name),
                      onSelectMetadataFile: file => form.setValue('metadataFile', file),
                    }}
                    isOidc={isOidc}
                    pending={pending}
                    isEditing
                    hasCertificate={connection.hasCertificate}
                    onModeChange={controller.onModeChange}
                  />
                </div>
              ) : null}
              <Separator />
              <div {...stylex.props(styles.stepStack)}>
                <StepHeading title={m.connectHeading} />
                {isOidc ? (
                  connection.redirectUri ? (
                    <CopyField
                      label={m.redirectUri}
                      value={connection.redirectUri}
                    />
                  ) : null
                ) : (
                  <>
                    {connection.acsUrl ? (
                      <CopyField
                        label={m.ssoUrl}
                        value={connection.acsUrl}
                      />
                    ) : null}
                    {connection.spEntityId ? (
                      <CopyField
                        label={m.audienceUri}
                        value={connection.spEntityId}
                      />
                    ) : null}
                  </>
                )}
              </div>
              <Separator />
              <ConnectionTestPanel
                kind='sso'
                provider={connection.provider}
                testUrl={controller.testUrl}
                runs={controller.runs}
                selectedRunId={controller.selectedRunId}
                onSelectRun={controller.setSelectedRunId}
                onStartTest={controller.onStartTest}
                isStartingTest={controller.isStartingTest}
                onRefresh={controller.onRefreshTest}
                isRefreshing={controller.isRefreshing}
                pending={pending}
                error={controller.testError}
              />
              <Separator />
              <div {...stylex.props(styles.row)}>
                <Confirmation
                  controller={controller.deleteConfirm}
                  trigger={
                    <Button
                      type='button'
                      size='sm'
                      variant='outline'
                      color='negative'
                      disabled={pending}
                    >
                      {m.deleteConnection}
                    </Button>
                  }
                  title={m.deleteSsoTitle}
                  description={m.deleteSsoDescription}
                  actionLabel={m.deleteConnection}
                  cancelLabel={m.cancel}
                />
              </div>
            </div>
          </Form>
        </HeadingLevelProvider>
      </Panel.Body>
      <Panel.Footer>
        <SubmitButton
          form={form.id}
          isPending={form.isSubmitting}
          disabled={!form.isDirty || !form.canSubmit || pending}
        >
          {m.save}
        </SubmitButton>
      </Panel.Footer>
    </Panel.Root>
  );
}

export function AccessManageDirectoryView({
  enterpriseConnectionId,
  model,
  backLabel,
  onBack,
}: {
  enterpriseConnectionId: string;
  model: DirectoryManageModel;
  backLabel?: string;
  onBack: () => void;
}) {
  const access = useMessages('organizationProfile').access;
  const m = access.setup;
  const controller = useManageDirectoryController({ enterpriseConnectionId, model, onBack });
  const { form, pending, snapshot } = controller;

  return (
    <Panel.Root
      back={{ label: backLabel ?? access.connections, onClick: onBack, disabled: pending }}
      render={<div {...themeProps('organization-profile-access-panel')} />}
    >
      <Panel.Body>
        <Panel.Title>{m.manageDirectoryTitle}</Panel.Title>
        {controller.loadState === 'loading' ? (
          <div {...stylex.props(styles.loadingBox)}>
            <Spinner
              size='md'
              label={m.loadingDirectory}
            />
          </div>
        ) : controller.loadState === 'error' || !snapshot ? (
          <EmptyState.Root role='alert'>
            <EmptyState.Icon glyph={ExclamationCircle} />
            <EmptyState.Label>{m.loadDirectoryError}</EmptyState.Label>
            <EmptyState.Actions>
              <Button onClick={controller.retryLoad}>{access.retry}</Button>
            </EmptyState.Actions>
          </EmptyState.Root>
        ) : (
          <HeadingLevelProvider>
            <Form
              id={form.id}
              onSubmit={form.handleSubmit}
            >
              <div {...stylex.props(styles.stepStack)}>
                {controller.error ? (
                  <Banner.Root
                    color='negative'
                    role='alert'
                  >
                    <Banner.Content>
                      <Banner.Label>{controller.error}</Banner.Label>
                    </Banner.Content>
                  </Banner.Root>
                ) : null}
                <ProviderSummaryCard
                  provider={snapshot.directory.provider}
                  label={directoryProviderLabel(snapshot.directory.provider, m.providers)}
                />
                <Field.Root
                  orientation='horizontal'
                  disabled={pending}
                >
                  <Field.Label>{m.enabled}</Field.Label>
                  <Switch
                    checked={form.values.enabled}
                    onChange={event => form.setValue('enabled', event.target.checked)}
                  />
                </Field.Root>
                <Field.Root>
                  <Field.Label>{m.name}</Field.Label>
                  <Input
                    readOnly
                    value={snapshot.directory.name}
                  />
                </Field.Root>
                <DirectoryCredentialsFields
                  form={{
                    id: form.id,
                    values: form.values,
                    fields: form.fields,
                    register: name => form.register(name),
                    onSelectServiceAccountFile: file => form.setValue('serviceAccountFile', file),
                  }}
                  configured={snapshot.directory}
                  token={controller.token}
                  pending={pending}
                  isSaving={false}
                  isRotating={controller.isRotating}
                  isEditing
                  credentialsConfigured={controller.credentialsConfigured}
                  onRotateToken={controller.onRotateToken}
                  onUpdateCredentials={controller.onUpdateCredentials}
                  canUpdateCredentials={controller.canUpdateCredentials}
                />
                <Separator />
                <div {...stylex.props(styles.stepStack)}>
                  <StepHeading
                    title={m.directoryAttributesTitle}
                    description={m.directoryAttributesDescription}
                  />
                  <AttributesTable
                    kind='directory'
                    provider={snapshot.directory.provider}
                  />
                </div>
                <Separator />
                <ConnectionTestPanel
                  kind='directory'
                  provider={snapshot.directory.provider}
                  runs={controller.run ? [controller.run] : []}
                  selectedRunId={controller.run?.id ?? null}
                  onRefresh={controller.onRefreshTest}
                  isRefreshing={controller.isRefreshing}
                  pending={pending}
                  error={controller.testError}
                />
                {controller.canManageRoles ? (
                  <>
                    <Separator />
                    <DirectoryRoleMappingSection
                      groups={controller.groups}
                      roles={controller.roles}
                      defaultRoleName={controller.defaultRoleName}
                      roleMappings={form.values.roleMappings}
                      syncGroups={form.values.syncGroups}
                      disabled={pending}
                      onToggleSync={checked => form.setValue('syncGroups', checked)}
                      onSetGroupRole={controller.setGroupRole}
                      onMoveGroupRole={controller.moveGroupRole}
                    />
                  </>
                ) : null}
                <Separator />
                <div {...stylex.props(styles.row)}>
                  <Confirmation
                    controller={controller.deleteConfirm}
                    trigger={
                      <Button
                        type='button'
                        size='sm'
                        variant='outline'
                        color='negative'
                        disabled={pending}
                      >
                        {m.deleteConnection}
                      </Button>
                    }
                    title={m.deleteDirectoryTitle}
                    description={m.deleteDirectoryDescription}
                    actionLabel={m.deleteConnection}
                    cancelLabel={m.cancel}
                  />
                </div>
              </div>
            </Form>
          </HeadingLevelProvider>
        )}
      </Panel.Body>
      {controller.loadState === 'ready' && snapshot ? (
        <Panel.Footer>
          <SubmitButton
            form={form.id}
            isPending={form.isSubmitting}
            disabled={!form.isDirty || pending}
          >
            {m.save}
          </SubmitButton>
        </Panel.Footer>
      ) : null}
    </Panel.Root>
  );
}
