import * as stylex from '@stylexjs/stylex';

import { ActionMenu } from '../../../components/action-menu';
import { Button, SubmitButton } from '../../../components/button';
import { Field } from '../../../components/field';
import { Icon } from '../../../components/icon';
import { Panel } from '../../../components/panel';
import { Radio } from '../../../components/radio';
import { Section } from '../../../components/section';
import { Select } from '../../../components/select';
import { Separator } from '../../../components/separator';
import { Switch } from '../../../components/switch';
import { Text } from '../../../components/text';
import { CheckmarkCircle } from '../../../icons/glyphs/checkmark-circle';
import { InformationCircle } from '../../../icons/glyphs/information-circle';
import { Plus } from '../../../icons/glyphs/plus';
import { X } from '../../../icons/glyphs/x';
import { XCircle } from '../../../icons/glyphs/x-circle';
import { fill, plural, useLocale, useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { themeProps } from '../../../props';
import { AccessConnectionSetup } from './access-connection-setup';
import { AccessAddDomainDialog, AccessDomainOwnershipDialog } from './access-domain.dialogs';
import type { PolicyEditorController, PolicyEditorDomainRow } from './access-policy-editor.controller';
import { styles } from './organization-profile-access-panel.styles';
import type {
  OrganizationAccessAuthentication,
  OrganizationAccessEnrollmentMode,
  OrganizationAccessMfa,
} from './organization-profile-access-panel.types';
import { DEFAULT_REVERIFICATION_HOURS, REVERIFICATION_HOURS } from './organization-profile-access-panel.utils';

const ENROLLMENT_MODES: readonly OrganizationAccessEnrollmentMode[] = [
  'manual_invitation',
  'automatic_invitation',
  'automatic_suggestion',
  'directory_sync',
];

export type AccessPolicyEditorViewProps = PolicyEditorController;

export function AccessPolicyEditorView(props: AccessPolicyEditorViewProps) {
  const m = useMessages('organizationProfile').access.editor;
  const { mode, isDefault, form, onSubmit, onSaveDraft, canPublish, isPublishing, isSavingDraft } = props;
  const isBusy = form.isSubmitting;
  return (
    <Panel.Root {...themeProps('organization-profile-access-policy-editor')}>
      <Panel.Title>{mode === 'add' ? m.addTitle : m.manageTitle}</Panel.Title>
      <Form
        id={form.id}
        onSubmit={onSubmit}
      >
        <Panel.Sections>
          {mode === 'manage' && !isDefault ? <StatusSection {...props} /> : null}
          {isDefault ? null : <DomainsSection {...props} />}
          <AuthenticationSection {...props} />
          <EnrollmentSection {...props} />
        </Panel.Sections>
        <div {...stylex.props(styles.footer)}>
          <Text
            role='alert'
            color='negative'
            xstyle={styles.fill}
          >
            {form.error}
          </Text>
          {isDefault ? null : (
            <SubmitButton
              type='button'
              variant='outline'
              color='neutral'
              isPending={isSavingDraft}
              pendingLabel={m.savingDraft}
              disabled={isBusy}
              onClick={onSaveDraft}
            >
              {m.saveDraft}
            </SubmitButton>
          )}
          <SubmitButton
            form={form.id}
            isPending={isPublishing}
            pendingLabel={mode === 'add' ? m.activating : m.saving}
            disabled={!canPublish || isSavingDraft}
            focusableWhenDisabled
          >
            {mode === 'add' ? m.activate : m.save}
          </SubmitButton>
        </div>
      </Form>
      <AccessAddDomainDialog {...props.addDomain} />
      <AccessDomainOwnershipDialog {...props.ownership} />
      <AccessConnectionSetup
        key={props.setup.session}
        open={props.setup.open}
        kind={props.setup.kind}
        providers={props.setup.kind === 'sso' ? props.data.ssoProviders : props.data.directoryProviders}
        effects={props.effects}
        onSaved={props.setup.onSaved}
        onClose={props.setup.onClose}
      />
    </Panel.Root>
  );
}

function StatusSection({ form, onActiveChange, mode }: AccessPolicyEditorViewProps) {
  const m = useMessages('organizationProfile').access.editor;
  if (mode !== 'manage') {
    return null;
  }
  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Title>{m.statusTitle}</Section.Title>
        </Section.Header>
        <Section.Body>
          <Section.Row>
            <Field.Root
              orientation='horizontal'
              disabled={form.isSubmitting}
            >
              <Switch
                checked={form.values.active}
                onChange={event => onActiveChange(event.target.checked)}
              />
              <Field.Label>{form.values.active ? m.active : m.inactive}</Field.Label>
            </Field.Root>
          </Section.Row>
        </Section.Body>
      </Section.Group>
    </Section.Root>
  );
}

function DomainsSection({ domains, form, addDomain, ownership, onRemoveDomain }: AccessPolicyEditorViewProps) {
  const m = useMessages('organizationProfile').access.domains;
  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Content>
            <Section.Title>{m.title}</Section.Title>
            <Section.Description>{m.hint}</Section.Description>
          </Section.Content>
          <Section.Actions>
            <Button
              aria-label={m.addLabel}
              color='neutral'
              size='sm'
              variant='outline'
              disabled={form.isSubmitting}
              onClick={addDomain.onOpen}
            >
              <Icon glyph={Plus} />
              {m.add}
            </Button>
          </Section.Actions>
        </Section.Header>
        <Section.Body>
          <Section.Items aria-label={m.listLabel}>
            {domains.length === 0 ? (
              <Section.Item>
                <Section.Content>
                  <Section.Description>{m.empty}</Section.Description>
                </Section.Content>
              </Section.Item>
            ) : (
              domains.map(row => (
                <DomainRow
                  key={row.domain.id}
                  row={row}
                  disabled={form.isSubmitting}
                  onVerify={() => ownership.onOpen(row.domain.id)}
                  onRemove={() => onRemoveDomain(row.domain.id)}
                />
              ))
            )}
          </Section.Items>
        </Section.Body>
      </Section.Group>
    </Section.Root>
  );
}

function StatusLabel({ verified, children }: { verified: boolean; children: string }) {
  return (
    <Text
      render={<span />}
      size='xs'
      color='foreground-secondary'
      xstyle={styles.tip}
    >
      <Icon glyph={verified ? CheckmarkCircle : XCircle} />
      {children}
    </Text>
  );
}

function DomainRow({
  row,
  disabled,
  onVerify,
  onRemove,
}: {
  row: PolicyEditorDomainRow;
  disabled: boolean;
  onVerify: () => void;
  onRemove: () => void;
}) {
  const m = useMessages('organizationProfile').access.domains;
  const { domain, showOwnership, needsOwnership } = row;
  const ownershipVerified = domain.ownership.status === 'verified';
  return (
    <Section.Row>
      <Section.Item wrap>
        <Section.Content>
          <Section.Label>{domain.name}</Section.Label>
        </Section.Content>
        <Section.Actions>
          <span {...stylex.props(styles.statuses)}>
            <StatusLabel verified={domain.associationVerified}>
              {domain.associationVerified ? m.associationVerified : m.associationUnverified}
            </StatusLabel>
            {showOwnership ? (
              <StatusLabel verified={ownershipVerified}>
                {ownershipVerified ? m.ownershipVerified : m.ownershipUnverified}
              </StatusLabel>
            ) : null}
          </span>
          <ActionMenu
            label={fill(m.manageLabel, { domain: domain.name })}
            disabled={disabled}
            actions={[
              ...(ownershipVerified ? [] : [{ label: m.verify, onClick: onVerify }]),
              { label: m.remove, color: 'negative' as const, onClick: onRemove },
            ]}
          />
        </Section.Actions>
      </Section.Item>
      {needsOwnership ? (
        <Section.Item>
          <Section.Content>
            <Text
              size='xs'
              color='foreground-secondary'
              xstyle={styles.tip}
            >
              <Icon glyph={InformationCircle} />
              {m.ownershipRequired}
            </Text>
          </Section.Content>
          <Section.Actions>
            <Button
              color='neutral'
              size='sm'
              variant='outline'
              aria-label={fill(m.verifyLabel, { domain: domain.name })}
              disabled={disabled}
              onClick={onVerify}
            >
              {m.verify}
            </Button>
          </Section.Actions>
        </Section.Item>
      ) : null}
    </Section.Row>
  );
}

function AuthenticationSection(props: AccessPolicyEditorViewProps) {
  const m = useMessages('organizationProfile').access.authentication;
  const locale = useLocale();
  const { form, onAuthenticationChange, onMfaChange, onReverificationChange } = props;
  const disabled = form.isSubmitting;
  const durationLabel = (hours: number) => {
    const duration = hours <= 24 ? plural(m.hours, hours, locale) : plural(m.days, hours / 24, locale);
    return hours === DEFAULT_REVERIFICATION_HOURS ? fill(m.defaultOption, { duration }) : duration;
  };
  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Title>{m.title}</Section.Title>
        </Section.Header>
        <Section.Body>
          <Section.Row>
            <div {...stylex.props(styles.stack)}>
              <Radio.Group<OrganizationAccessAuthentication>
                aria-label={m.title}
                value={form.values.authentication}
                onValueChange={onAuthenticationChange}
                disabled={disabled}
              >
                <RadioChoice
                  value='default'
                  label={m.defaultLabel}
                  description={m.defaultDescription}
                />
                <RadioChoice
                  value='sso'
                  label={m.ssoLabel}
                  description={m.ssoDescription}
                />
              </Radio.Group>
              {form.values.authentication === 'sso' ? <ConnectionsField {...props} /> : null}
              <Separator />
              <Radio.Group<OrganizationAccessMfa>
                aria-label={m.mfaTitle}
                value={form.values.mfa}
                onValueChange={onMfaChange}
                disabled={disabled}
              >
                <Text
                  render={<span />}
                  size='sm'
                >
                  {m.mfaTitle}
                </Text>
                <RadioChoice
                  value='optional'
                  label={m.mfaOptionalLabel}
                  description={m.mfaOptionalDescription}
                />
                <RadioChoice
                  value='required'
                  label={m.mfaRequiredLabel}
                  description={m.mfaRequiredDescription}
                />
              </Radio.Group>
              <Separator />
              <Field.Root disabled={disabled}>
                <Field.Label>{m.reverificationLabel}</Field.Label>
                <Select.Root
                  items={REVERIFICATION_HOURS.map(hours => ({ value: String(hours), label: durationLabel(hours) }))}
                  value={String(form.values.reverificationHours)}
                  onValueChange={value => {
                    if (value !== null) {
                      onReverificationChange(Number(value));
                    }
                  }}
                >
                  <Select.Trigger xstyle={styles.select} />
                  <Select.Popup />
                </Select.Root>
              </Field.Root>
            </div>
          </Section.Row>
        </Section.Body>
      </Section.Group>
    </Section.Root>
  );
}

function RadioChoice({ value, label, description }: { value: string; label: string; description: string }) {
  return (
    <Field.Root orientation='horizontal'>
      <Radio.Item value={value} />
      <Field.Content>
        <Field.Label>{label}</Field.Label>
        <Field.Description>{description}</Field.Description>
      </Field.Content>
    </Field.Root>
  );
}

function ConnectionsField({
  form,
  data,
  connectionSlots,
  onConnectionChange,
  onRemoveConnectionSlot,
  onAddConnection,
}: AccessPolicyEditorViewProps) {
  const m = useMessages('organizationProfile').access.authentication;
  const disabled = form.isSubmitting;
  if (data.ssoConnections.length === 0) {
    return (
      <div {...stylex.props(styles.nested)}>
        <div>
          <Button
            color='neutral'
            size='sm'
            variant='outline'
            disabled={disabled}
            onClick={() => onAddConnection('sso')}
          >
            <Icon glyph={Plus} />
            {m.addConnection}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div {...stylex.props(styles.nested)}>
      <Text size='xs'>{m.connectionsLabel}</Text>
      {connectionSlots.map(slot => {
        const label = fill(m.connectionLabel, { index: slot.index + 1 });
        return (
          <div
            key={slot.index}
            {...stylex.props(styles.connectionRow)}
          >
            <Field.Root disabled={disabled}>
              <Select.Root
                items={slot.items}
                value={slot.value}
                onValueChange={value => onConnectionChange(slot.index, value)}
              >
                <Select.Trigger
                  aria-label={label}
                  placeholder={m.connectionPlaceholder}
                  xstyle={styles.select}
                />
                <Select.Popup />
              </Select.Root>
            </Field.Root>
            {connectionSlots.length > 1 ? (
              <Button
                color='neutral'
                size='sm'
                variant='ghost'
                shape='square'
                aria-label={fill(m.removeConnection, { index: slot.index + 1 })}
                disabled={disabled}
                onClick={() => onRemoveConnectionSlot(slot.index)}
              >
                <Icon glyph={X} />
              </Button>
            ) : null}
          </div>
        );
      })}
      <div {...stylex.props(styles.inline)}>
        <Button
          aria-label={m.addConnection}
          color='neutral'
          size='sm'
          variant='outline'
          disabled={disabled}
          onClick={() => onAddConnection('sso')}
        >
          <Icon glyph={Plus} />
          {m.add}
        </Button>
      </div>
    </div>
  );
}

function EnrollmentSection({
  form,
  data,
  directoryItems,
  onEnrollmentChange,
  onDirectoryChange,
  onAddConnection,
}: AccessPolicyEditorViewProps) {
  const m = useMessages('organizationProfile').access.enrollment;
  const disabled = form.isSubmitting;
  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Title>{m.title}</Section.Title>
        </Section.Header>
        <Section.Body>
          <Section.Row>
            <div {...stylex.props(styles.stack)}>
              <Radio.Group<OrganizationAccessEnrollmentMode>
                aria-label={m.title}
                value={form.values.enrollmentMode}
                onValueChange={onEnrollmentChange}
                disabled={disabled}
              >
                {ENROLLMENT_MODES.map(mode => (
                  <RadioChoice
                    key={mode}
                    value={mode}
                    label={m.modes[mode].label}
                    description={m.modes[mode].description}
                  />
                ))}
              </Radio.Group>
              {form.values.enrollmentMode === 'directory_sync' ? (
                <div {...stylex.props(styles.nested)}>
                  {data.directoryConnections.length > 0 ? (
                    <Field.Root disabled={disabled}>
                      <Field.Label>{m.directoryLabel}</Field.Label>
                      <Select.Root
                        items={directoryItems}
                        value={form.values.directoryConnectionId}
                        onValueChange={onDirectoryChange}
                      >
                        <Select.Trigger
                          placeholder={m.directoryPlaceholder}
                          xstyle={styles.select}
                        />
                        <Select.Popup />
                      </Select.Root>
                    </Field.Root>
                  ) : null}
                  <div>
                    <Button
                      color='neutral'
                      size='sm'
                      variant='outline'
                      disabled={disabled}
                      onClick={() => onAddConnection('directory')}
                    >
                      <Icon glyph={Plus} />
                      {m.addDirectory}
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          </Section.Row>
        </Section.Body>
      </Section.Group>
    </Section.Root>
  );
}
