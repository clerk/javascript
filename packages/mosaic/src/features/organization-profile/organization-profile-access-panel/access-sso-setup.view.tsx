import * as stylex from '@stylexjs/stylex';

import { Banner } from '../../../components/banner';
import { Field } from '../../../components/field';
import { Flow } from '../../../components/flow';
import { Icon } from '../../../components/icon';
import { Input } from '../../../components/input';
import { Section } from '../../../components/section';
import { Select } from '../../../components/select';
import { InformationCircle } from '../../../icons/glyphs/information-circle';
import { useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { iconAlign } from '../../../styles/icon-align.styles';
import { colors, sizes as typographySizes, styles as typographyStyles } from '../../../styles/typography.styles';
import {
  AttributesTable,
  ConnectionTestPanel,
  CopyField,
  SavedStep,
  SetupModalShell,
  SsoMetadataFields,
  SsoProviderStep,
  StepHeading,
} from './access-connection-setup.view';
import type { SsoSetupController } from './access-sso-setup.controller';
import { useSsoSetupController } from './access-sso-setup.controller';
import { styles } from './organization-profile-access-panel.styles';
import type { SsoSetupModel } from './organization-profile-access-panel.types';

function SsoConfigureStep({ controller }: { controller: SsoSetupController }) {
  const m = useMessages('organizationProfile').access.setup;
  const { form, pending, eligibleDomains, configured } = controller;
  const domainItems = eligibleDomains.map(domain => ({ value: domain, label: domain }));

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading
        title={m.configureSso}
        description={m.configureSsoDescription}
      />
      <Field.Root disabled={pending || configured !== null}>
        <Field.Label>{m.name}</Field.Label>
        <Input {...form.register('name')} />
      </Field.Root>
      {eligibleDomains.length === 0 ? (
        <Banner.Root color='warning'>
          <Banner.Content>
            <Banner.Label>{m.ssoRequiresVerifiedDomain}</Banner.Label>
          </Banner.Content>
        </Banner.Root>
      ) : (
        <Field.Root disabled={pending || configured !== null}>
          <Field.Label>{m.domain}</Field.Label>
          <Select.Root
            value={form.values.domain}
            items={domainItems}
            onValueChange={next => {
              if (next) {
                form.setValue('domain', next);
              }
            }}
          >
            <Select.Trigger placeholder={m.domainPlaceholder} />
            <Select.Popup />
          </Select.Root>
        </Field.Root>
      )}
    </div>
  );
}

function SsoSamlAppStep({ controller }: { controller: SsoSetupController }) {
  const m = useMessages('organizationProfile').access.setup;
  const { form, configured } = controller;
  const isOkta = form.values.provider === 'saml_okta';

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading
        title={m.createSamlApp}
        description={isOkta ? m.oktaSamlInstructions : m.samlInstructions}
      />
      {configured?.acsUrl ? (
        <CopyField
          label={m.ssoUrl}
          value={configured.acsUrl}
        />
      ) : null}
      {configured?.spEntityId ? (
        <CopyField
          label={m.audienceUri}
          value={configured.spEntityId}
        />
      ) : null}
      {isOkta ? (
        <div {...stylex.props(styles.stepHeading)}>
          <Section.Title>{m.completeSamlIntegration}</Section.Title>
          <ul
            {...stylex.props(
              typographyStyles.base,
              typographySizes.sm,
              colors['foreground-secondary'],
              styles.instructionsList,
              styles.instructionsBullets,
            )}
          >
            <li>{m.oktaCompleteStepOne}</li>
            <li>{m.oktaCompleteStepTwo}</li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function SsoAttributesStep({ controller }: { controller: SsoSetupController }) {
  const m = useMessages('organizationProfile').access.setup;
  const isOkta = controller.form.values.provider === 'saml_okta';

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading
        title={m.attributeStatements}
        description={isOkta ? m.oktaAttributeDescription : m.attributeDescription}
      />
      <AttributesTable
        kind='sso'
        provider={controller.form.values.provider}
      />
    </div>
  );
}

function SsoAssignmentStep({ controller }: { controller: SsoSetupController }) {
  const m = useMessages('organizationProfile').access.setup;
  const isOkta = controller.form.values.provider === 'saml_okta';

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading
        title={m.assignTitle}
        description={isOkta ? m.oktaAssignDescription : m.assignDescription}
      />
      <ol
        {...stylex.props(
          typographyStyles.base,
          typographySizes.sm,
          colors['foreground-secondary'],
          styles.instructionsList,
        )}
      >
        <li>{isOkta ? m.oktaAssignStepOne : m.assignStepOne}</li>
        <li>{isOkta ? m.oktaAssignStepTwo : m.assignStepTwo}</li>
      </ol>
      <div {...stylex.props(styles.tipRow)}>
        <Icon
          glyph={InformationCircle}
          xstyle={[colors['foreground-secondary'], iconAlign.text]}
        />
        <Section.Description>{m.assignTip}</Section.Description>
      </div>
    </div>
  );
}

function SsoMetadataStep({ controller }: { controller: SsoSetupController }) {
  const m = useMessages('organizationProfile').access.setup;
  const { form, isOidc, pending, configured } = controller;
  const isOkta = form.values.provider === 'saml_okta';

  return (
    <div {...stylex.props(styles.stepStack)}>
      <StepHeading
        title={isOidc ? m.configureOidc : isOkta ? m.oktaMetadataHeading : m.metadataHeading}
        description={isOidc ? m.oidcInstructions : isOkta ? m.oktaMetadataInstructions : undefined}
      />
      {isOidc && configured?.redirectUri ? (
        <CopyField
          label={m.redirectUri}
          value={configured.redirectUri}
        />
      ) : null}
      <SsoMetadataFields
        form={{
          id: form.id,
          values: form.values,
          register: name => form.register(name),
          onSelectMetadataFile: file => form.setValue('metadataFile', file),
        }}
        isOidc={isOidc}
        pending={pending}
        onModeChange={controller.selectMode}
      />
    </div>
  );
}

function AccessSsoSetupDialogContent({
  model,
  onComplete,
  onClose,
}: {
  model: SsoSetupModel;
  onComplete?: () => void;
  onClose: () => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const controller = useSsoSetupController({ model, onComplete, onClose });

  return (
    <SetupModalShell
      open
      title={m.newSsoTitle}
      error={controller.error}
      stepIndex={controller.stepIndex}
      stepTotal={controller.stepTotal}
      isSaved={controller.isSaved}
      formId={controller.form.id}
      pending={controller.pending}
      isSaving={controller.isSaving}
      canBack={controller.canBack}
      canContinue={controller.canContinue}
      submitLabel={m.continue}
      onOpenChange={controller.onOpenChange}
      onBack={controller.onBack}
      onDone={controller.onDone}
    >
      <Form
        id={controller.form.id}
        onSubmit={controller.onSubmit}
      >
        <Flow.Root
          value={controller.state}
          direction={controller.direction}
          state={controller}
        >
          {c => (
            <>
              <Flow.Step ids={['provider']}>
                <SsoProviderStep
                  value={c.form.values.provider}
                  disabled={c.pending}
                  onChange={c.selectProvider}
                />
              </Flow.Step>
              <Flow.Step ids={['configure', 'creating']}>
                <SsoConfigureStep controller={c} />
              </Flow.Step>
              <Flow.Step ids={['samlApp']}>
                <SsoSamlAppStep controller={c} />
              </Flow.Step>
              <Flow.Step ids={['attributes']}>
                <SsoAttributesStep controller={c} />
              </Flow.Step>
              <Flow.Step ids={['assignment']}>
                <SsoAssignmentStep controller={c} />
              </Flow.Step>
              <Flow.Step ids={['metadata', 'saving', 'startingTest']}>
                <SsoMetadataStep controller={c} />
              </Flow.Step>
              <Flow.Step ids={['test', 'testing', 'enabling']}>
                <ConnectionTestPanel
                  kind='sso'
                  provider={c.form.values.provider}
                  testUrl={c.testUrl}
                  runs={c.runs}
                  selectedRunId={c.selectedRunId}
                  onSelectRun={c.onSelectRun}
                  onRefresh={c.onRefreshTest}
                  isRefreshing={c.isRefreshing}
                  pending={c.pending}
                  error={c.testError}
                />
              </Flow.Step>
              <Flow.Step ids={['saved', 'done']}>
                <SavedStep title={m.ssoSavedTitle} />
              </Flow.Step>
            </>
          )}
        </Flow.Root>
      </Form>
    </SetupModalShell>
  );
}

export function AccessSsoSetupDialog({
  open,
  model,
  onComplete,
  onClose,
}: {
  open: boolean;
  model: SsoSetupModel;
  onComplete?: () => void;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <AccessSsoSetupDialogContent
      model={model}
      onComplete={onComplete}
      onClose={onClose}
    />
  );
}
