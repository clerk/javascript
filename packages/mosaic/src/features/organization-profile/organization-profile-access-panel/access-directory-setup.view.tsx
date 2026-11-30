import * as stylex from '@stylexjs/stylex';

import { Banner } from '../../../components/banner';
import { Button, SubmitButton } from '../../../components/button';
import { DataList } from '../../../components/data-list';
import { EmptyState } from '../../../components/empty-state';
import { Field } from '../../../components/field';
import { Icon } from '../../../components/icon';
import { Item } from '../../../components/item';
import { Panel } from '../../../components/panel';
import { Section } from '../../../components/section';
import { Switch } from '../../../components/switch';
import { ChevronDown } from '../../../icons/glyphs/chevron-down';
import { RotateAntiClockwise } from '../../../icons/glyphs/rotate-anti-clockwise';
import { ShieldCheck } from '../../../icons/glyphs/shield-check';
import { useMessages } from '../../../localization';
import { Collapsible } from '../../../primitives/collapsible';
import { Form } from '../../../primitives/form';
import { mergeStyleProps, themeProps } from '../../../props';
import { styles } from './access.styles';
import {
  ConnectionAttributesTable,
  ConnectionInput,
  GoogleDirectoryCredentials,
} from './access-connection-fields.view';
import { AccessConnectionTest } from './access-connection-test.view';
import type { AccessDirectorySetupController } from './access-directory-setup.controller';
import { AccessCopyField, AccessProviderIcon, AccessSelect, StepTitle } from './access-fields.view';
import { AccessProviderStep } from './access-provider-step.view';
import { AccessStepIndicator } from './access-step-indicator.view';

export function AccessDirectorySetupFooter({ controller }: { controller: AccessDirectorySetupController }) {
  const m = useMessages('organizationProfile').access;

  return (
    <>
      {controller.step !== 'saved' && controller.step !== 'provider' ? (
        <AccessStepIndicator
          current={controller.directoryStep}
          total={4}
        />
      ) : null}
      {controller.step === 'provider' ? (
        <Button
          fullWidth={false}
          variant='outline'
          color='neutral'
          disabled={controller.pending}
          onClick={controller.onCancel}
        >
          {m.back}
        </Button>
      ) : controller.step !== 'saved' && controller.step !== 'configure' && controller.step !== 'instructions' ? (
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
    </>
  );
}

export function AccessDirectorySetupView({ controller }: { controller: AccessDirectorySetupController }) {
  const m = useMessages('organizationProfile').access;

  return (
    <Panel.Root render={<div {...themeProps('organization-profile-access-panel')} />}>
      <Panel.Title>{m.directoryTitle}</Panel.Title>
      <div {...stylex.props(styles.stack)}>
        <Section.Error>{controller.saveError}</Section.Error>
        {controller.step === 'provider' ? (
          <Form
            id={controller.form.id}
            onSubmit={controller.onSubmit}
          >
            <div {...stylex.props(styles.stack)}>
              <AccessProviderStep
                kind='directory'
                value={controller.form.values.provider}
                disabled={controller.pending}
                onChange={controller.onProvider}
              />
              {controller.matchingSsoConnections.length === 0 ? (
                <Banner.Root color='warning'>
                  <Banner.Label>{m.missingSso}</Banner.Label>
                </Banner.Root>
              ) : null}
            </div>
          </Form>
        ) : null}
        {controller.step === 'configure' || controller.step === 'instructions' ? (
          <DirectoryConfigureStep controller={controller} />
        ) : null}
        {controller.step === 'attributes' ? (
          <Form
            id={controller.form.id}
            onSubmit={controller.onSubmit}
          >
            <StepTitle description={m.directoryAttributes}>{m.attributes}</StepTitle>
            <div {...stylex.props(styles.stepContent)}>
              <ConnectionAttributesTable
                kind='directory'
                provider={controller.form.values.provider}
              />
            </div>
          </Form>
        ) : null}
        {controller.step === 'test' ? (
          <Form
            id={controller.form.id}
            onSubmit={controller.onSubmit}
          >
            <AccessConnectionTest
              form={controller.form}
              kind='directory'
              pending={controller.pending}
              testUrl=''
              onTest={controller.onTest}
              result={controller.result}
              testing={controller.isTesting}
              error={controller.testError}
            />
          </Form>
        ) : null}
        {controller.step === 'roles' ? <DirectoryRolesStep controller={controller} /> : null}
        {controller.step === 'saved' ? (
          <Form
            id={controller.form.id}
            onSubmit={controller.onSubmit}
          >
            <EmptyState.Root
              tabIndex={-1}
              xstyle={styles.savedState}
            >
              <EmptyState.Icon glyph={ShieldCheck} />
              <EmptyState.Label>{m.directorySaved}</EmptyState.Label>
              <EmptyState.Description>{m.savedDescription}</EmptyState.Description>
            </EmptyState.Root>
          </Form>
        ) : null}
      </div>
    </Panel.Root>
  );
}

function DirectoryConfigureStep({ controller }: { controller: AccessDirectorySetupController }) {
  const m = useMessages('organizationProfile').access;
  const provider = controller.form.values.provider;
  const google = provider === 'google';

  return (
    <>
      <StepTitle description={m.directoryConfigureDescription}>{m.configure}</StepTitle>
      <Form
        id={controller.form.id}
        onSubmit={controller.onSubmit}
        {...mergeStyleProps(themeProps('access-connection-form'), stylex.props(styles.stepContent))}
      >
        <div {...mergeStyleProps(themeProps('access-selected-provider'), stylex.props(styles.providerGroup))}>
          <Item.Root>
            <Item.Media>
              <AccessProviderIcon provider={provider} />
            </Item.Media>
            <Item.Content>
              <Item.Label>{provider === 'saml' ? m.customDirectory : m.providers[provider]}</Item.Label>
            </Item.Content>
            <Item.Actions>
              <Button
                variant='outline'
                color='neutral'
                onClick={controller.onBack}
                disabled={!controller.canBack}
              >
                {m.change}
              </Button>
            </Item.Actions>
          </Item.Root>
          <div {...mergeStyleProps(themeProps('access-provider-instructions'), stylex.props(styles.instructions))}>
            <Collapsible.Root>
              <Collapsible.Trigger
                render={
                  <Button
                    variant='ghost'
                    color='neutral'
                    size='xs'
                    fullWidth
                    xstyle={styles.instructionsTrigger}
                  />
                }
              >
                {m.viewInstructions}
                <Icon glyph={ChevronDown} />
              </Collapsible.Trigger>
              <Collapsible.Panel>
                <div {...stylex.props(styles.instructionsContent)}>
                  <Section.Description>{google ? m.googleInstructions : m.directoryInstructions}</Section.Description>
                </div>
              </Collapsible.Panel>
            </Collapsible.Root>
          </div>
        </div>
        <ConnectionInput
          controller={controller}
          name='name'
          readOnly={Boolean(controller.configured)}
          label={m.name}
        />
        {controller.matchingSsoConnections.length > 1 ? (
          <AccessSelect
            label={m.ssoConnection}
            value={controller.form.values.ssoConnectionId || null}
            items={controller.matchingSsoConnections.map(item => ({
              value: item.id,
              label: item.configuration.name,
              provider: item.configuration.provider,
            }))}
            onChange={id => controller.form.setValue('ssoConnectionId', id)}
            disabled={controller.pending || Boolean(controller.configured)}
          />
        ) : null}
        {controller.matchingSsoConnections.length === 0 ? (
          <Banner.Root color='warning'>
            <Banner.Label>{m.missingSso}</Banner.Label>
          </Banner.Root>
        ) : null}
        {google ? (
          <GoogleDirectoryCredentials controller={controller} />
        ) : (
          <>
            <AccessCopyField
              label={m.scimEndpoint}
              value={controller.configured?.endpointUrl ?? ''}
            />
            <div {...stylex.props(styles.connectionRow)}>
              <div {...stylex.props(styles.grow)}>
                <AccessCopyField
                  label={m.bearerToken}
                  value={controller.token}
                />
              </div>
              {!controller.configured ? (
                <SubmitButton
                  type='button'
                  variant='outline'
                  color='neutral'
                  isPending={controller.isSaving}
                  disabled={!controller.canConfigure}
                  onClick={controller.onConfigure}
                >
                  <Icon glyph={RotateAntiClockwise} />
                  {m.generateToken}
                </SubmitButton>
              ) : !controller.token ? (
                <SubmitButton
                  type='button'
                  variant='outline'
                  color='neutral'
                  isPending={controller.isRotating}
                  disabled={!controller.canRotateToken}
                  onClick={controller.onRotateToken}
                >
                  <Icon glyph={RotateAntiClockwise} />
                  {m.generateNewToken}
                </SubmitButton>
              ) : null}
            </div>
            <Banner.Root>
              <Banner.Label>{m.tokenNotice}</Banner.Label>
            </Banner.Root>
          </>
        )}
      </Form>
    </>
  );
}

function DirectoryRolesStep({ controller }: { controller: AccessDirectorySetupController }) {
  const m = useMessages('organizationProfile').access;
  const groups = controller.result?.groups ?? [];

  return (
    <Form
      id={controller.form.id}
      onSubmit={controller.onSubmit}
    >
      <StepTitle>{m.roles}</StepTitle>
      <div {...stylex.props(styles.stepContent)}>
        <Section.Description>{m.roleDescription}</Section.Description>
        {controller.defaultRoleLabel ? (
          <DataList.Root divided={false}>
            <DataList.Item>
              <DataList.Label>{m.defaultRole}</DataList.Label>
              <DataList.Value>{controller.defaultRoleLabel}</DataList.Value>
            </DataList.Item>
          </DataList.Root>
        ) : null}
        <Field.Root
          orientation='horizontal'
          disabled={controller.pending || !controller.canManageDirectoryRoles}
        >
          <Switch
            checked={controller.form.values.syncGroups}
            onChange={event => controller.form.setValue('syncGroups', event.target.checked)}
          />
          <Field.Label>{m.syncGroups}</Field.Label>
        </Field.Root>
        {controller.form.values.syncGroups
          ? groups.map(group => (
              <AccessSelect
                key={group}
                label={controller.result?.groupNames?.[group] ?? group}
                value={controller.form.values.groupRoles[group] ?? controller.result?.groupRoles?.[group] ?? 'none'}
                items={controller.roles}
                onChange={value =>
                  controller.form.setValue('groupRoles', {
                    ...controller.form.values.groupRoles,
                    [group]: value,
                  })
                }
                disabled={controller.pending || !controller.canManageDirectoryRoles}
              />
            ))
          : null}
      </div>
    </Form>
  );
}
