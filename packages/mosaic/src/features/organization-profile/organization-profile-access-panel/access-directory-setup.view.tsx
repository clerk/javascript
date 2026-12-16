import * as stylex from '@stylexjs/stylex';

import { Banner } from '../../../components/banner';
import { Field } from '../../../components/field';
import { Flow } from '../../../components/flow';
import { Input } from '../../../components/input';
import { Select } from '../../../components/select';
import { useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import {
  AttributesTable,
  ConnectionTestPanel,
  DirectoryCredentialsFields,
  DirectoryProviderStep,
  DirectoryRoleMappingSection,
  SavedStep,
  SetupModalShell,
  StepHeading,
} from './access-connection-setup.view';
import type { DirectorySetupController } from './access-directory-setup.controller';
import { useDirectorySetupController } from './access-directory-setup.controller';
import { styles } from './organization-profile-access-panel.styles';
import type { AccessConnection, DirectorySetupModel } from './organization-profile-access-panel.types';

function DirectoryConfigureStep({ controller }: { controller: DirectorySetupController }) {
  const m = useMessages('organizationProfile').access.setup;
  const { form, configured, pending, matchingSsoConnections } = controller;
  const isGoogle = form.values.provider === 'google';
  const ssoItems = matchingSsoConnections.map(connection => ({
    value: connection.id,
    label: connection.name,
  }));

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading
        title={m.configureDirectory}
        description={isGoogle ? m.googleInstructions : m.directoryInstructions}
      />
      <Field.Root disabled={pending || configured !== null}>
        <Field.Label>{m.name}</Field.Label>
        <Input {...form.register('name')} />
      </Field.Root>
      {matchingSsoConnections.length > 1 ? (
        <Field.Root disabled={pending || configured !== null}>
          <Field.Label>{m.ssoConnection}</Field.Label>
          <Select.Root
            value={form.values.enterpriseConnectionId}
            items={ssoItems}
            onValueChange={next => {
              if (next) {
                form.setValue('enterpriseConnectionId', next);
              }
            }}
          >
            <Select.Trigger />
            <Select.Popup />
          </Select.Root>
        </Field.Root>
      ) : null}
      <DirectoryCredentialsFields
        form={{
          id: form.id,
          values: form.values,
          fields: form.fields,
          register: name => form.register(name),
          onSelectServiceAccountFile: file => form.setValue('serviceAccountFile', file),
        }}
        configured={configured}
        token={controller.token}
        pending={pending}
        isSaving={controller.isSaving}
        isRotating={controller.isRotating}
        canGenerateToken={controller.canGenerateToken}
        onGenerateToken={controller.onGenerateToken}
        onRotateToken={controller.onRotateToken}
      />
    </div>
  );
}

function AccessDirectorySetupDialogContent({
  model,
  connections,
  onComplete,
  onClose,
}: {
  model: DirectorySetupModel;
  connections: AccessConnection[];
  onComplete?: () => void;
  onClose: () => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const controller = useDirectorySetupController({ model, connections, onComplete, onClose });

  return (
    <SetupModalShell
      open
      title={m.newDirectoryTitle}
      error={controller.error}
      stepIndex={controller.stepIndex}
      stepTotal={controller.stepTotal}
      isSaved={controller.isSaved}
      formId={controller.form.id}
      pending={controller.pending}
      isSaving={controller.isSaving}
      canBack={controller.canBack}
      canContinue={controller.canContinue}
      submitLabel={controller.submitLabel}
      onOpenChange={controller.onOpenChange}
      onBack={controller.onBack}
      onDone={controller.onDone}
    >
      <Form
        id={controller.form.id}
        onSubmit={controller.onSubmit}
      >
        <Flow.Root
          value={controller.displayStep}
          direction={controller.direction}
          state={controller}
        >
          {c => (
            <>
              <Flow.Step ids={['provider']}>
                <div {...stylex.props(styles.stepStack)}>
                  <DirectoryProviderStep
                    value={c.form.values.provider}
                    disabled={c.pending}
                    onChange={c.selectProvider}
                  />
                  {c.matchingSsoConnections.length === 0 ? (
                    <Banner.Root color='warning'>
                      <Banner.Content>
                        <Banner.Label>{m.missingSso}</Banner.Label>
                      </Banner.Content>
                    </Banner.Root>
                  ) : null}
                </div>
              </Flow.Step>
              <Flow.Step ids={['configure', 'configuring']}>
                <DirectoryConfigureStep controller={c} />
              </Flow.Step>
              <Flow.Step ids={['attributes']}>
                <div {...stylex.props(styles.stepStack)}>
                  <StepHeading
                    title={m.directoryAttributesTitle}
                    description={m.directoryAttributesDescription}
                  />
                  <AttributesTable
                    kind='directory'
                    provider={c.form.values.provider}
                  />
                </div>
              </Flow.Step>
              <Flow.Step ids={['test', 'testing']}>
                <ConnectionTestPanel
                  kind='directory'
                  provider={c.form.values.provider}
                  runs={c.run ? [c.run] : []}
                  selectedRunId={c.run?.id ?? null}
                  onRefresh={c.onRefreshTest}
                  isRefreshing={c.isRefreshing}
                  pending={c.pending}
                  error={c.testError}
                />
              </Flow.Step>
              <Flow.Step ids={['roles', 'saving']}>
                <DirectoryRoleMappingSection
                  groups={c.run?.groups ?? []}
                  roles={c.roles}
                  defaultRoleName={c.defaultRoleName}
                  roleMappings={c.form.values.roleMappings}
                  syncGroups={c.form.values.syncGroups}
                  disabled={c.pending}
                  onToggleSync={checked => c.form.setValue('syncGroups', checked)}
                  onSetGroupRole={c.setGroupRole}
                  onMoveGroupRole={c.moveGroupRole}
                />
              </Flow.Step>
              <Flow.Step ids={['saved', 'done']}>
                <SavedStep title={m.directorySavedTitle} />
              </Flow.Step>
            </>
          )}
        </Flow.Root>
      </Form>
    </SetupModalShell>
  );
}

export function AccessDirectorySetupDialog({
  open,
  model,
  connections,
  onComplete,
  onClose,
}: {
  open: boolean;
  model: DirectorySetupModel;
  connections: AccessConnection[];
  onComplete?: () => void;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <AccessDirectorySetupDialogContent
      model={model}
      connections={connections}
      onComplete={onComplete}
      onClose={onClose}
    />
  );
}
