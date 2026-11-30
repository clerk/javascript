import * as stylex from '@stylexjs/stylex';

import { Banner } from '../../../components/banner';
import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { Dialog } from '../../../components/dialog';
import { EmptyState } from '../../../components/empty-state';
import { Flow } from '../../../components/flow';
import { Section } from '../../../components/section';
import { ShieldCheck } from '../../../icons/glyphs/shield-check';
import { useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { mergeStyleProps, themeProps } from '../../../props';
import { styles } from './access.styles';
import type { AccessConnection, AccessSsoSetupData } from './access.types';
import {
  ConnectionAttributesTable,
  ConnectionInput,
  SsoConnectValues,
  SsoMetadataFields,
} from './access-connection-fields.view';
import { AccessConnectionTest } from './access-connection-test.view';
import { AccessSelect, StepTitle } from './access-fields.view';
import { AccessProviderStep } from './access-provider-step.view';
import type { AccessSsoSetupController } from './access-sso-setup.controller';
import { useAccessSsoSetupController } from './access-sso-setup.controller';
import { AccessStepIndicator } from './access-step-indicator.view';

export function AccessSsoSetupDialog({
  open,
  data,
  onComplete,
  onClose,
}: {
  open: boolean;
  data: AccessSsoSetupData;
  onComplete: (connection: AccessConnection) => void;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <AccessSsoSetupDialogContent
      data={data}
      onComplete={onComplete}
      onClose={onClose}
    />
  );
}

function AccessSsoSetupDialogContent({
  data,
  onComplete,
  onClose,
}: {
  data: AccessSsoSetupData;
  onComplete: (connection: AccessConnection) => void;
  onClose: () => void;
}) {
  const m = useMessages('organizationProfile').access;
  const controller = useAccessSsoSetupController({ data, onComplete, onClose });

  return (
    <Dialog.Root
      open
      onOpenChange={controller.onOpenChange}
    >
      <Dialog.Popup compactPlacement='center'>
        <Card.Root
          size='lg'
          xstyle={styles.dialogCard}
          renderBranding={false}
        >
          <Card.Header>
            <Card.Title>{m.ssoTitle}</Card.Title>
          </Card.Header>
          <Card.Banner
            role='alert'
            color='negative'
          >
            {controller.saveError}
          </Card.Banner>
          <Card.Content>
            <Form
              id={controller.form.id}
              onSubmit={controller.onSubmit}
            >
              <Flow.Root
                value={controller.step}
                direction={controller.direction}
                state={controller}
              >
                {current => (
                  <>
                    <Flow.Step
                      ids={['provider']}
                      xstyle={styles.connectionStep}
                    >
                      <AccessProviderStep
                        kind='sso'
                        value={current.form.values.provider}
                        disabled={current.pending}
                        onChange={current.onProvider}
                      />
                    </Flow.Step>
                    <Flow.Step
                      ids={['configure']}
                      xstyle={styles.connectionStep}
                    >
                      <SsoConfigureStep controller={current} />
                    </Flow.Step>
                    <Flow.Step
                      ids={['attributes']}
                      xstyle={styles.connectionStep}
                    >
                      <SsoAttributesStep controller={current} />
                    </Flow.Step>
                    <Flow.Step
                      ids={['assignment']}
                      xstyle={styles.connectionStep}
                    >
                      <SsoAssignmentStep controller={current} />
                    </Flow.Step>
                    <Flow.Step
                      ids={['metadata']}
                      xstyle={styles.connectionStep}
                    >
                      <div {...mergeStyleProps(themeProps('access-connection-form'), stylex.props(styles.stepContent))}>
                        {current.configured ? (
                          <SsoConnectValues
                            oidc={current.form.values.provider === 'oidc'}
                            connection={current.configured}
                          />
                        ) : null}
                        <SsoMetadataFields
                          controller={current}
                          showInstructions
                        />
                      </div>
                    </Flow.Step>
                    <Flow.Step
                      ids={['test']}
                      xstyle={styles.connectionStep}
                    >
                      <AccessConnectionTest
                        form={current.form}
                        kind='sso'
                        pending={current.pending}
                        onStartTest={current.onStartTest}
                        testUrl={current.testUrl}
                        onTest={current.onTest}
                        result={current.result}
                        testing={current.isTesting}
                        error={current.testError}
                      />
                    </Flow.Step>
                    <Flow.Step
                      ids={['saved']}
                      xstyle={styles.connectionStep}
                    >
                      <SsoSavedStep />
                    </Flow.Step>
                  </>
                )}
              </Flow.Root>
            </Form>
          </Card.Content>
          <Card.Footer xstyle={styles.footer}>
            {controller.step !== 'saved' ? (
              <AccessStepIndicator
                current={controller.progress}
                total={3}
              />
            ) : null}
            {controller.step === 'saved' ? (
              <Button
                fullWidth={false}
                variant='outline'
                color='neutral'
                onClick={() => controller.onOpenChange(false)}
              >
                {m.cancel}
              </Button>
            ) : null}
            {controller.step === 'provider' ? (
              <Button
                fullWidth={false}
                variant='outline'
                color='neutral'
                disabled={controller.pending}
                onClick={() => controller.onOpenChange(false)}
              >
                {m.back}
              </Button>
            ) : controller.step !== 'saved' ? (
              <Button
                fullWidth={false}
                variant='outline'
                color='neutral'
                disabled={!controller.canBack}
                onClick={controller.onBack}
              >
                {m.back}
              </Button>
            ) : null}
            <SubmitButton
              fullWidth={false}
              form={controller.form.id}
              isPending={controller.isSaving}
              disabled={!controller.canContinue}
            >
              {controller.canSave ? m.save : m.continue}
            </SubmitButton>
          </Card.Footer>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function SsoConfigureStep({ controller }: { controller: AccessSsoSetupController }) {
  const m = useMessages('organizationProfile').access;
  const provider = controller.form.values.provider;
  const ssoInstructions = {
    okta: m.oktaSamlInstructions,
    oidc: m.oidcInstructions,
    saml: m.samlInstructions,
    entra: m.samlInstructions,
    google: m.samlInstructions,
  };
  const domainItems = (controller.configured?.configuration.domains ?? controller.data.eligibleSsoDomains ?? []).map(
    domain => ({ value: domain, label: domain }),
  );

  return (
    <>
      <StepTitle description={ssoInstructions[provider]}>
        {provider === 'oidc' ? m.configure : m.createSamlApp}
      </StepTitle>
      <div {...mergeStyleProps(themeProps('access-connection-form'), stylex.props(styles.stepContent))}>
        <ConnectionInput
          controller={controller}
          name='name'
          readOnly={Boolean(controller.configured)}
          label={m.name}
        />
        {domainItems.length ? (
          <AccessSelect
            label={m.domain}
            value={controller.form.values.domains?.[0] ?? null}
            items={domainItems}
            onChange={domain => controller.form.setValue('domains', [domain])}
            disabled={controller.pending || Boolean(controller.configured)}
          />
        ) : (
          <Banner.Root color='warning'>
            <Banner.Label>{m.ssoRequiresVerifiedDomain}</Banner.Label>
          </Banner.Root>
        )}
        {provider === 'okta' ? (
          <div {...stylex.props(styles.headingGroup)}>
            <Section.Label>{m.completeSamlIntegration}</Section.Label>
            <ul {...stylex.props(styles.instructionsList, styles.instructionsBullets)}>
              <li>{m.oktaCompleteStepOne}</li>
              <li>{m.oktaCompleteStepTwo}</li>
            </ul>
          </div>
        ) : null}
      </div>
    </>
  );
}

function SsoAttributesStep({ controller }: { controller: AccessSsoSetupController }) {
  const m = useMessages('organizationProfile').access;
  const provider = controller.form.values.provider;

  return (
    <>
      <StepTitle description={provider === 'okta' ? m.oktaAttributeDescription : m.attributeDescription}>
        {m.attributeStatements}
      </StepTitle>
      <div {...stylex.props(styles.stepContent)}>
        <ConnectionAttributesTable
          kind='sso'
          provider={provider}
        />
      </div>
    </>
  );
}

function SsoAssignmentStep({ controller }: { controller: AccessSsoSetupController }) {
  const m = useMessages('organizationProfile').access;
  const okta = controller.form.values.provider === 'okta';

  return (
    <>
      <StepTitle description={okta ? m.oktaAssignmentDescription : m.assignmentDescription}>{m.assignment}</StepTitle>
      <div {...stylex.props(styles.stepContent)}>
        <ol {...stylex.props(styles.instructionsList)}>
          <li>{okta ? m.oktaAssignStepOne : m.assignStepOne}</li>
          <li>{okta ? m.oktaAssignStepTwo : m.assignStepTwo}</li>
        </ol>
        <Banner.Root>
          <Banner.Label>{okta ? m.oktaAssignmentTip : m.assignmentTip}</Banner.Label>
        </Banner.Root>
      </div>
    </>
  );
}

function SsoSavedStep() {
  const m = useMessages('organizationProfile').access;
  const focus = Flow.useFlowAutoFocus<HTMLDivElement>();

  return (
    <EmptyState.Root
      ref={focus}
      tabIndex={-1}
      xstyle={styles.savedState}
    >
      <EmptyState.Icon glyph={ShieldCheck} />
      <EmptyState.Label>{m.ssoSaved}</EmptyState.Label>
      <EmptyState.Description>{m.savedDescription}</EmptyState.Description>
    </EmptyState.Root>
  );
}
