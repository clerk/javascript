import * as stylex from '@stylexjs/stylex';

import { Button } from '../../../components/button';
import { Field } from '../../../components/field';
import { Flow } from '../../../components/flow';
import { Input } from '../../../components/input';
import { useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { directoryProviderLabel } from './access-connection-setup.utils';
import {
  AttributesTable,
  DirectoryCredentialsFields,
  DirectoryProviderStep,
  DirectoryProvisioningTestCard,
  DirectoryRoleMappingSection,
  ProviderSummaryCard,
  SavedStep,
  SetupModalShell,
  StepHeading,
} from './access-connection-setup.view';
import type { DirectorySetupController } from './access-directory-setup.controller';
import { styles } from './organization-profile-access-panel.styles';
import type { DirectorySyncProvider } from './organization-profile-access-panel.types';

function directoryInstructionsFor(
  provider: DirectorySyncProvider,
  m: {
    oktaDirectoryStepOne: string;
    oktaDirectoryStepTwo: string;
    entraDirectoryStepOne: string;
    entraDirectoryStepTwo: string;
    googleDirectoryStepOne: string;
    googleDirectoryStepTwo: string;
    customDirectoryStepOne: string;
    customDirectoryStepTwo: string;
  },
): readonly string[] {
  switch (provider) {
    case 'okta':
      return [m.oktaDirectoryStepOne, m.oktaDirectoryStepTwo];
    case 'entra':
      return [m.entraDirectoryStepOne, m.entraDirectoryStepTwo];
    case 'google':
      return [m.googleDirectoryStepOne, m.googleDirectoryStepTwo];
    case 'custom':
      return [m.customDirectoryStepOne, m.customDirectoryStepTwo];
  }
}

function DirectoryConfigureStep({ controller }: { controller: DirectorySetupController }) {
  const m = useMessages('organizationProfile').access.setup;
  const { form, configured, pending } = controller;
  const isGoogle = form.values.provider === 'google';

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading
        title={m.configureDirectory}
        description={isGoogle ? m.googleInstructions : m.directoryInstructions}
      />
      <ProviderSummaryCard
        provider={form.values.provider}
        label={directoryProviderLabel(form.values.provider, m.providers)}
        instructions={directoryInstructionsFor(form.values.provider, m)}
        action={
          configured === null ? (
            <Button
              type='button'
              size='md'
              variant='outline'
              color='neutral'
              disabled={pending}
              onClick={controller.onBack}
            >
              {m.change}
            </Button>
          ) : null
        }
      />
      <DirectoryCredentialsFields
        nameField={
          <Field.Root disabled={pending || configured !== null}>
            <Field.Label>{m.name}</Field.Label>
            <Input {...form.register('name')} />
          </Field.Root>
        }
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
        showTokenNotice
        onGenerateToken={controller.onGenerateToken}
        onRotateToken={controller.onRotateToken}
      />
    </div>
  );
}

export function AccessDirectorySetupView({ controller }: { controller: DirectorySetupController }) {
  const m = useMessages('organizationProfile').access.setup;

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
          animation='none'
          direction={controller.direction}
          state={controller}
        >
          {c => (
            <>
              <Flow.Step ids={['provider']}>
                <DirectoryProviderStep
                  value={c.form.values.provider}
                  disabled={c.pending}
                  onChange={c.selectProvider}
                />
              </Flow.Step>
              <Flow.Step ids={['configure', 'configuring']}>
                <DirectoryConfigureStep controller={c} />
              </Flow.Step>
              <Flow.Step ids={['test', 'testing']}>
                <div {...stylex.props(styles.stepStack)}>
                  <StepHeading
                    title={m.directoryAttributesTitle}
                    description={m.directoryAttributesDescription}
                  />
                  <AttributesTable
                    kind='directory'
                    provider={c.form.values.provider}
                  />
                  <DirectoryProvisioningTestCard
                    provider={c.form.values.provider}
                    run={c.run}
                    error={c.testError}
                    isRefreshing={c.isRefreshing}
                    onRefresh={c.onRefreshTest}
                  />
                </div>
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
