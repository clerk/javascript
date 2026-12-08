import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { Dialog } from '../../../components/dialog';
import { Field } from '../../../components/field';
import { Input } from '../../../components/input';
import { Panel } from '../../../components/panel';
import { Section } from '../../../components/section';
import { Separator } from '../../../components/separator';
import { Spinner } from '../../../components/spinner';
import { Switch } from '../../../components/switch';
import { Text } from '../../../components/text';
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

function DeleteConnectionDialog({
  open,
  title,
  description,
  isDeleting,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  isDeleting: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const m = useMessages('organizationProfile').access.setup;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={next => {
        if (!isDeleting) {
          onOpenChange(next);
        }
      }}
    >
      <Dialog.Popup compactPlacement='center'>
        <Card.Root
          size='md'
          renderBranding={false}
        >
          <Card.Header>
            <Card.Title>{title}</Card.Title>
          </Card.Header>
          <Card.Content>
            <Text
              size='sm'
              color='foreground-secondary'
            >
              {description}
            </Text>
          </Card.Content>
          <Card.Footer>
            <div {...stylex.props(styles.footerActions)}>
              <Button
                type='button'
                fullWidth={false}
                variant='outline'
                color='neutral'
                disabled={isDeleting}
                onClick={() => onOpenChange(false)}
              >
                {m.cancel}
              </Button>
              <SubmitButton
                type='button'
                fullWidth={false}
                color='negative'
                isPending={isDeleting}
                onClick={onConfirm}
              >
                {m.deleteConnection}
              </SubmitButton>
            </div>
          </Card.Footer>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function ProviderSummaryCard({ provider, label, action }: { provider: string; label: string; action?: ReactNode }) {
  return (
    <Section.Body>
      <Section.Row>
        <div {...stylex.props(styles.providerCard)}>
          <span {...stylex.props(styles.connectionName)}>
            <AccessProviderIcon provider={provider} />
            <Text size='sm'>{label}</Text>
          </span>
          {action}
        </div>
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
        <Form
          id={form.id}
          onSubmit={form.handleSubmit}
        >
          <div {...stylex.props(styles.manageStack)}>
            {controller.error ? <Section.Error>{controller.error}</Section.Error> : null}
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
              <Button
                type='button'
                size='sm'
                variant='outline'
                color='negative'
                disabled={pending}
                onClick={() => controller.setConfirmDelete(true)}
              >
                {m.deleteConnection}
              </Button>
            </div>
          </div>
        </Form>
      </Panel.Body>
      <Panel.Footer>
        <div {...stylex.props(styles.footerActions)}>
          <SubmitButton
            fullWidth={false}
            form={form.id}
            isPending={form.isSubmitting}
            disabled={!form.isDirty || !form.canSubmit || pending}
          >
            {m.save}
          </SubmitButton>
        </div>
      </Panel.Footer>
      <DeleteConnectionDialog
        open={controller.confirmDelete}
        title={m.deleteSsoTitle}
        description={m.deleteSsoDescription}
        isDeleting={controller.isDeleting}
        onOpenChange={controller.setConfirmDelete}
        onConfirm={controller.onConfirmDelete}
      />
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
          <div {...stylex.props(styles.errorRow)}>
            <Section.Error>{m.loadDirectoryError}</Section.Error>
            <Button
              type='button'
              size='sm'
              variant='outline'
              color='neutral'
              onClick={controller.retryLoad}
            >
              {access.retry}
            </Button>
          </div>
        ) : (
          <Form
            id={form.id}
            onSubmit={form.handleSubmit}
          >
            <div {...stylex.props(styles.manageStack)}>
              {controller.error ? <Section.Error>{controller.error}</Section.Error> : null}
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
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  color='negative'
                  disabled={pending}
                  onClick={() => controller.setConfirmDelete(true)}
                >
                  {m.deleteConnection}
                </Button>
              </div>
            </div>
          </Form>
        )}
      </Panel.Body>
      {controller.loadState === 'ready' && snapshot ? (
        <Panel.Footer>
          <div {...stylex.props(styles.footerActions)}>
            <SubmitButton
              fullWidth={false}
              form={form.id}
              isPending={form.isSubmitting}
              disabled={!form.isDirty || pending}
            >
              {m.save}
            </SubmitButton>
          </div>
        </Panel.Footer>
      ) : null}
      <DeleteConnectionDialog
        open={controller.confirmDelete}
        title={m.deleteDirectoryTitle}
        description={m.deleteDirectoryDescription}
        isDeleting={controller.isDeleting}
        onOpenChange={controller.setConfirmDelete}
        onConfirm={controller.onConfirmDelete}
      />
    </Panel.Root>
  );
}
