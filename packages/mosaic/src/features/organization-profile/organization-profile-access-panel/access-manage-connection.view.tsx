import * as stylex from '@stylexjs/stylex';

import { Confirmation } from '../../../blocks/confirmation';
import { Banner } from '../../../components/banner';
import { Button, SubmitButton } from '../../../components/button';
import { EmptyState } from '../../../components/empty-state';
import { Field } from '../../../components/field';
import { Input } from '../../../components/input';
import { Panel } from '../../../components/panel';
import { Section } from '../../../components/section';
import { Spinner } from '../../../components/spinner';
import { Switch } from '../../../components/switch';
import { ExclamationCircle } from '../../../icons/glyphs/exclamation-circle';
import { useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { themeProps } from '../../../props';
import { directoryProviderLabel, ssoProviderLabel } from './access-connection-setup.utils';
import {
  AttributesTable,
  ConnectionTestPanel,
  CopyField,
  DirectoryCredentialsFields,
  DirectoryRoleMappingSection,
  ProviderSummaryCard,
  SsoMetadataFields,
} from './access-connection-setup.view';
import type { ManageDirectoryController, ManageSsoController } from './access-manage-connection.controller';
import { styles } from './organization-profile-access-panel.styles';

export interface AccessManageSsoViewProps {
  controller: ManageSsoController;
  backLabel?: string;
  onBack: () => void;
}

export function AccessManageSsoView({ controller, backLabel, onBack }: AccessManageSsoViewProps) {
  const access = useMessages('organizationProfile').access;
  const m = access.setup;
  const { connection, form, pending, isOidc } = controller;

  return (
    <Panel.Root
      back={{ label: backLabel ?? access.connections, onClick: onBack, disabled: pending }}
      render={<div {...themeProps('organization-profile-access-panel')} />}
    >
      <Panel.Body>
        <Panel.Title>{m.manageSsoTitle}</Panel.Title>
        <Panel.Sections
          render={
            <Form
              id={form.id}
              onSubmit={form.handleSubmit}
            />
          }
        >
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
          <Section.Root>
            <Section.Group>
              <Section.Header>
                <Section.Content>
                  <Section.Title>{access.status}</Section.Title>
                </Section.Content>
              </Section.Header>
              <Section.Body>
                <Section.Row>
                  <Field.Root
                    orientation='horizontal'
                    disabled={pending}
                  >
                    <Switch
                      aria-label={access.status}
                      checked={form.values.active}
                      onChange={event => form.setValue('active', event.target.checked)}
                    />
                    <Field.Label>{form.values.active ? access.active : access.inactive}</Field.Label>
                  </Field.Root>
                </Section.Row>
              </Section.Body>
            </Section.Group>
            <Section.Group>
              <Section.Header>
                <Section.Content>
                  <Section.Title>{m.connectionHeading}</Section.Title>
                </Section.Content>
              </Section.Header>
              <ProviderSummaryCard
                provider={connection.provider}
                label={ssoProviderLabel(connection.provider, m.providers)}
                action={
                  <Button
                    type='button'
                    size='md'
                    variant='outline'
                    color='neutral'
                    disabled={pending}
                    onClick={controller.toggleEditingSettings}
                  >
                    {controller.editingSettings ? m.done : m.edit}
                  </Button>
                }
              />
            </Section.Group>
            <Section.Group>
              <Section.Header>
                <Section.Content>
                  <Section.Title>{m.detailsHeading}</Section.Title>
                </Section.Content>
              </Section.Header>
              <Section.Body>
                <Section.Row>
                  <Field.Root disabled={pending}>
                    <Field.Label>{m.name}</Field.Label>
                    <Input {...form.register('name')} />
                  </Field.Root>
                </Section.Row>
                {controller.editingSettings ? (
                  <Section.Row>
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
                  </Section.Row>
                ) : null}
                {isOidc ? (
                  connection.redirectUri ? (
                    <Section.Row>
                      <CopyField
                        label={m.redirectUri}
                        value={connection.redirectUri}
                      />
                    </Section.Row>
                  ) : null
                ) : (
                  <>
                    {connection.acsUrl ? (
                      <Section.Row>
                        <CopyField
                          label={m.acsUrl}
                          value={connection.acsUrl}
                        />
                      </Section.Row>
                    ) : null}
                    {connection.spEntityId ? (
                      <Section.Row>
                        <CopyField
                          label={m.entityId}
                          value={connection.spEntityId}
                        />
                      </Section.Row>
                    ) : null}
                  </>
                )}
              </Section.Body>
            </Section.Group>
            <ConnectionTestPanel
              kind='sso'
              provider={connection.provider}
              headerVariant='section'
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
          </Section.Root>
        </Panel.Sections>
      </Panel.Body>
      <Panel.Footer>
        <Button
          type='button'
          variant='outline'
          color='neutral'
          disabled={pending}
          onClick={onBack}
        >
          {m.cancel}
        </Button>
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

export function AccessManageDirectoryStatusView({
  status,
  backLabel,
  onBack,
  onRetry,
}: {
  status: 'loading' | 'error';
  backLabel?: string;
  onBack: () => void;
  onRetry?: () => void;
}) {
  const access = useMessages('organizationProfile').access;
  const m = access.setup;

  return (
    <Panel.Root
      back={{ label: backLabel ?? access.connections, onClick: onBack }}
      render={<div {...themeProps('organization-profile-access-panel')} />}
    >
      <Panel.Body>
        <Panel.Title>{m.manageDirectoryTitle}</Panel.Title>
        {status === 'loading' ? (
          <div {...stylex.props(styles.loadingBox)}>
            <Spinner
              size='md'
              label={m.loadingDirectory}
            />
          </div>
        ) : (
          <EmptyState.Root role='alert'>
            <EmptyState.Icon glyph={ExclamationCircle} />
            <EmptyState.Label>{m.loadDirectoryError}</EmptyState.Label>
            {onRetry ? (
              <EmptyState.Actions>
                <Button onClick={onRetry}>{access.retry}</Button>
              </EmptyState.Actions>
            ) : null}
          </EmptyState.Root>
        )}
      </Panel.Body>
    </Panel.Root>
  );
}

export interface AccessManageDirectoryViewProps {
  controller: ManageDirectoryController;
  backLabel?: string;
  onBack: () => void;
}

export function AccessManageDirectoryView({ controller, backLabel, onBack }: AccessManageDirectoryViewProps) {
  const access = useMessages('organizationProfile').access;
  const m = access.setup;
  const { form, pending, snapshot } = controller;

  return (
    <Panel.Root
      back={{ label: backLabel ?? access.connections, onClick: onBack, disabled: pending }}
      render={<div {...themeProps('organization-profile-access-panel')} />}
    >
      <Panel.Body>
        <Panel.Title>{m.manageDirectoryTitle}</Panel.Title>
        <Panel.Sections
          render={
            <Form
              id={form.id}
              onSubmit={form.handleSubmit}
            />
          }
        >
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
          <Section.Root>
            <Section.Group>
              <Section.Header>
                <Section.Content>
                  <Section.Title>{access.status}</Section.Title>
                </Section.Content>
              </Section.Header>
              <Section.Body>
                <Section.Row>
                  <Field.Root
                    orientation='horizontal'
                    disabled={pending}
                  >
                    <Switch
                      aria-label={access.status}
                      checked={form.values.enabled}
                      onChange={event => form.setValue('enabled', event.target.checked)}
                    />
                    <Field.Label>{form.values.enabled ? access.active : access.inactive}</Field.Label>
                  </Field.Root>
                </Section.Row>
              </Section.Body>
            </Section.Group>
            <Section.Group>
              <Section.Header>
                <Section.Content>
                  <Section.Title>{m.connectionHeading}</Section.Title>
                </Section.Content>
              </Section.Header>
              <ProviderSummaryCard
                provider={snapshot.directory.provider}
                label={directoryProviderLabel(snapshot.directory.provider, m.providers)}
              />
            </Section.Group>
            <Section.Group>
              <Section.Header>
                <Section.Content>
                  <Section.Title>{m.detailsHeading}</Section.Title>
                </Section.Content>
              </Section.Header>
              <DirectoryCredentialsFields
                nameField={
                  <Field.Root>
                    <Field.Label>{m.name}</Field.Label>
                    <Input
                      readOnly
                      value={snapshot.directory.name}
                    />
                  </Field.Root>
                }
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
                contained
                showTokenNotice={false}
                credentialsConfigured={controller.credentialsConfigured}
                onRotateToken={controller.onRotateToken}
                onUpdateCredentials={controller.onUpdateCredentials}
                canUpdateCredentials={controller.canUpdateCredentials}
              />
            </Section.Group>
            <Section.Group>
              <Section.Header>
                <Section.Content>
                  <Section.Title>{m.directoryAttributesTitle}</Section.Title>
                </Section.Content>
              </Section.Header>
              <AttributesTable
                kind='directory'
                provider={snapshot.directory.provider}
              />
            </Section.Group>
            {controller.canManageRoles ? (
              <DirectoryRoleMappingSection
                groups={controller.groups}
                roles={controller.roles}
                defaultRoleName={controller.defaultRoleName}
                roleMappings={form.values.roleMappings}
                syncGroups={form.values.syncGroups}
                disabled={pending}
                headerVariant='section'
                onToggleSync={checked => form.setValue('syncGroups', checked)}
                onSetGroupRole={controller.setGroupRole}
                onMoveGroupRole={controller.moveGroupRole}
              />
            ) : null}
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
          </Section.Root>
        </Panel.Sections>
      </Panel.Body>
      <Panel.Footer>
        <Button
          type='button'
          variant='outline'
          color='neutral'
          disabled={pending}
          onClick={onBack}
        >
          {m.cancel}
        </Button>
        <SubmitButton
          form={form.id}
          isPending={form.isSubmitting}
          disabled={!form.isDirty || pending}
        >
          {m.save}
        </SubmitButton>
      </Panel.Footer>
    </Panel.Root>
  );
}
