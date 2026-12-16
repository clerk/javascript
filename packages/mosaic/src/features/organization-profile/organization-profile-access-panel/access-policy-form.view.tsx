import * as stylex from '@stylexjs/stylex';

import type { ActionMenuAction } from '../../../components/action-menu';
import { ActionMenu } from '../../../components/action-menu';
import { Badge } from '../../../components/badge';
import { Banner } from '../../../components/banner';
import { Button, SubmitButton } from '../../../components/button';
import { Field } from '../../../components/field';
import { Icon } from '../../../components/icon';
import { Panel } from '../../../components/panel';
import { Radio } from '../../../components/radio';
import { Section } from '../../../components/section';
import { Select } from '../../../components/select';
import { Switch } from '../../../components/switch';
import { Text } from '../../../components/text';
import { Tooltip } from '../../../components/tooltip';
import { CheckmarkCircle } from '../../../icons/glyphs/checkmark-circle';
import { Cog6Teeth } from '../../../icons/glyphs/cog-6-teeth';
import { ExclamationCircle } from '../../../icons/glyphs/exclamation-circle';
import { Plus } from '../../../icons/glyphs/plus';
import { X } from '../../../icons/glyphs/x';
import { XCircle } from '../../../icons/glyphs/x-circle';
import { fill, useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { mergeStyleProps, themeProps } from '../../../props';
import { iconAlign } from '../../../styles/icon-align.styles';
import { colors, truncationStyles } from '../../../styles/typography.styles';
import { AccessProviderIcon } from './access-connection-name.view';
import { AddDomainDialog, VerifyAssociationDialog, VerifyOwnershipDialog } from './access-policy-dialogs.view';
import type { AccessPolicyFormController } from './access-policy-form.controller';
import { useAccessPolicyFormController } from './access-policy-form.controller';
import { styles } from './organization-profile-access-panel.styles';
import type {
  AccessConnection,
  AccessDirectoryConnection,
  AccessPolicy,
  AccessPolicyAuthKind,
  AccessPolicyFormValues,
  EmailPolicyEnrollmentMode,
  PolicyManageModel,
} from './organization-profile-access-panel.types';

function DomainStatusIndicator({ verified, label }: { verified: boolean; label: string }) {
  return (
    <span {...stylex.props(styles.statusChip)}>
      <Icon
        glyph={verified ? CheckmarkCircle : XCircle}
        xstyle={colors[verified ? 'positive' : 'foreground-secondary']}
      />
      <Text
        render={<span />}
        size='xs'
        color='foreground-secondary'
      >
        {label}
      </Text>
    </span>
  );
}

function VerificationNoticeFooter({
  message,
  disabled,
  onVerify,
}: {
  message: string;
  disabled: boolean;
  onVerify: () => void;
}) {
  const m = useMessages('organizationProfile').access.policy;
  return (
    <div {...mergeStyleProps(themeProps('access-domain-notice'), stylex.props(styles.verificationFooter))}>
      <div {...stylex.props(styles.domainNoticeContent)}>
        <Icon
          glyph={ExclamationCircle}
          xstyle={iconAlign.text}
        />
        <span>{message}</span>
      </div>
      <Button
        type='button'
        size='sm'
        variant='outline'
        color='neutral'
        disabled={disabled}
        onClick={onVerify}
      >
        {m.verify}
      </Button>
    </div>
  );
}

function buildDomainActions(
  controller: AccessPolicyFormController,
  domain: AccessPolicy['domains'][number],
  labels: { verifyOwnership: string; verifyAssociation: string; removeDomain: string },
): ActionMenuAction[] {
  const { ownership, association } = controller;
  const actions: ActionMenuAction[] = [];
  if (!domain.ownershipVerified && controller.canSelectSso && ownership.canVerify) {
    actions.push({ label: labels.verifyOwnership, onClick: () => ownership.onOpen(domain.name) });
  }
  if (!domain.affiliationVerified && association.canVerifyDomain(domain.name)) {
    actions.push({ label: labels.verifyAssociation, onClick: () => association.onOpen(domain.name) });
  }
  actions.push({
    label: labels.removeDomain,
    color: 'negative',
    onClick: () => controller.removeDomain(domain.name),
  });
  return actions;
}

function PolicyDomainEntry({
  controller,
  domain,
}: {
  controller: AccessPolicyFormController;
  domain: AccessPolicy['domains'][number];
}) {
  const m = useMessages('organizationProfile').access.policy;
  const { form, pending, ownership, association } = controller;
  const isSso = form.values.authKind === 'sso';
  const showOwnershipNotice = isSso && ownership.canVerify && !domain.ownershipVerified;
  const showAssociationNotice =
    !isSso &&
    form.values.emailEnrollmentMode !== 'invitation_only' &&
    !domain.affiliationVerified &&
    association.canVerifyDomain(domain.name);
  const hasNotice = showOwnershipNotice || showAssociationNotice;
  const actions = buildDomainActions(controller, domain, m);

  return (
    <div {...stylex.props(styles.domainEntry)}>
      <Section.Row xstyle={[styles.domainRowSurface, hasNotice && styles.domainRowWithNotice]}>
        <div {...stylex.props(styles.domainRow)}>
          <Text size='sm'>{domain.name}</Text>
          <div {...stylex.props(styles.domainStatuses)}>
            {domain.affiliationVerified ? (
              <DomainStatusIndicator
                verified
                label={m.associationVerified}
              />
            ) : !isSso ? (
              <DomainStatusIndicator
                verified={false}
                label={m.associationUnverified}
              />
            ) : null}
            {isSso ? (
              <DomainStatusIndicator
                verified={domain.ownershipVerified}
                label={domain.ownershipVerified ? m.ownershipVerified : m.ownershipUnverified}
              />
            ) : null}
            <ActionMenu
              label={fill(m.domainActionsLabel, { domain: domain.name })}
              disabled={pending}
              actions={actions}
            />
          </div>
        </div>
      </Section.Row>
      {showOwnershipNotice ? (
        <VerificationNoticeFooter
          message={m.ownershipNotice}
          disabled={pending}
          onVerify={() => ownership.onOpen(domain.name)}
        />
      ) : showAssociationNotice ? (
        <VerificationNoticeFooter
          message={m.associationNotice}
          disabled={pending}
          onVerify={() => association.onOpen(domain.name)}
        />
      ) : null}
    </div>
  );
}

function AccessPolicyDomainsSection({ controller }: { controller: AccessPolicyFormController }) {
  const m = useMessages('organizationProfile').access.policy;
  const { form, pending } = controller;
  const domains = form.values.domains;
  const heading = domains.length > 0 ? m.domainsHeading : m.targetHeading;

  return (
    <Section.Group>
      <Section.Header>
        <Section.Content>
          <Section.Title>{heading}</Section.Title>
        </Section.Content>
        <Section.Actions>
          <Button
            type='button'
            size='sm'
            variant='outline'
            color='neutral'
            disabled={pending}
            onClick={() => controller.addDomain.onOpenChange(true)}
          >
            <Icon glyph={Plus} />
            {m.addDomain}
          </Button>
        </Section.Actions>
      </Section.Header>
      <Section.Body xstyle={styles.domainBody}>
        {domains.length === 0 ? (
          <Section.Row xstyle={styles.domainRowSurface}>
            <Text
              size='sm'
              color='foreground-secondary'
            >
              {m.noDomains}
            </Text>
          </Section.Row>
        ) : (
          domains.map(domain => (
            <PolicyDomainEntry
              key={domain.name}
              controller={controller}
              domain={domain}
            />
          ))
        )}
      </Section.Body>
    </Section.Group>
  );
}

function ConnectionSlotRow({
  controller,
  selectedId,
  index,
  canRemove,
  onManageSso,
}: {
  controller: AccessPolicyFormController;
  selectedId: string;
  index: number;
  canRemove: boolean;
  onManageSso?: (connectionId: string, draft: AccessPolicyFormValues) => void;
}) {
  const access = useMessages('organizationProfile').access;
  const m = access.policy;
  const { pending } = controller;
  const options = controller.getConnectionsForSlot(index);
  const selected = options.find(item => item.id === selectedId);
  const selectItems = options.map(item => ({
    value: item.id,
    label: item.active ? item.name : `${item.name} (${access.inactive})`,
  }));

  return (
    <div {...stylex.props(styles.connectionSlotRow)}>
      <Select.Root
        value={selectedId || null}
        items={selectItems}
        onValueChange={next => {
          if (next) {
            controller.setConnectionSlot(index, next);
          }
        }}
      >
        <Select.Trigger
          aria-label={m.connectionsLabel}
          placeholder={m.selectConnection}
          disabled={pending}
          xstyle={styles.connectionSlotSelect}
        >
          {selected
            ? () => (
                <span {...stylex.props(styles.connectionName)}>
                  <Select.Media>
                    <AccessProviderIcon
                      provider={selected.provider}
                      logoPublicUrl={selected.logoPublicUrl}
                    />
                  </Select.Media>
                  <span {...stylex.props(truncationStyles.singleLine)}>{selected.name}</span>
                </span>
              )
            : undefined}
        </Select.Trigger>
        <Select.Popup>
          {options.map(item => (
            <Select.Item
              key={item.id}
              value={item.id}
              label={item.active ? item.name : `${item.name} (${access.inactive})`}
            >
              <Select.Media>
                <AccessProviderIcon
                  provider={item.provider}
                  logoPublicUrl={item.logoPublicUrl}
                />
              </Select.Media>
              <Select.Content>
                <Select.Label>{item.name}</Select.Label>
              </Select.Content>
              {!item.active ? <Badge color='neutral'>{access.inactive}</Badge> : null}
              <Select.ItemIndicator />
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Root>
      {selectedId && onManageSso ? (
        <Button
          type='button'
          size='md'
          variant='outline'
          color='neutral'
          shape='square'
          aria-label={m.manageConnection}
          disabled={pending}
          onClick={() => onManageSso(selectedId, controller.form.values)}
        >
          <Icon glyph={Cog6Teeth} />
        </Button>
      ) : null}
      {canRemove ? (
        <Button
          type='button'
          size='md'
          variant='outline'
          color='neutral'
          shape='square'
          aria-label={m.removeConnection}
          disabled={pending}
          onClick={() => controller.removeConnectionSlot(index)}
        >
          <Icon glyph={X} />
        </Button>
      ) : null}
    </div>
  );
}

function SsoConnectionsControls({
  controller,
  onAddSso,
  onManageSso,
}: {
  controller: AccessPolicyFormController;
  onAddSso?: (onCreated: (connectionId: string) => void) => void;
  onManageSso?: (connectionId: string, draft: AccessPolicyFormValues) => void;
}) {
  const m = useMessages('organizationProfile').access.policy;
  const { form, pending } = controller;
  const selectedIds = form.values.connectionIds.filter(Boolean);
  const slots = controller.hasMoreConnections ? [...selectedIds, ''] : selectedIds;

  return (
    <>
      {slots.length === 0 ? (
        onAddSso ? (
          <div {...stylex.props(styles.row)}>
            <Button
              type='button'
              size='sm'
              variant='outline'
              color='neutral'
              disabled={pending}
              onClick={() => onAddSso(controller.appendConnection)}
            >
              <Icon glyph={Plus} />
              {m.addConnection}
            </Button>
          </div>
        ) : null
      ) : (
        <>
          <Text
            size='sm'
            xstyle={styles.nestedFieldLabel}
          >
            {m.connectionsLabel}
          </Text>
          {slots.map((selectedId, index) => (
            <ConnectionSlotRow
              key={selectedId || 'empty-slot'}
              controller={controller}
              selectedId={selectedId}
              index={index}
              canRemove={Boolean(selectedId)}
              onManageSso={onManageSso}
            />
          ))}
          {onAddSso ? (
            <div {...stylex.props(styles.row)}>
              <Button
                type='button'
                size='sm'
                variant='outline'
                color='neutral'
                disabled={pending}
                onClick={() => onAddSso(controller.appendConnection)}
              >
                <Icon glyph={Plus} />
                {m.addConnection}
              </Button>
            </div>
          ) : null}
        </>
      )}
      {controller.inactiveSelectedConnection ? (
        <Banner.Root color='warning'>
          <Banner.Content>
            <Banner.Label>{m.inactiveConnectionNote}</Banner.Label>
          </Banner.Content>
        </Banner.Root>
      ) : null}
    </>
  );
}

function AccessPolicyAuthSection({
  controller,
  onAddSso,
  onManageSso,
}: {
  controller: AccessPolicyFormController;
  onAddSso?: (onCreated: (connectionId: string) => void) => void;
  onManageSso?: (connectionId: string, draft: AccessPolicyFormValues) => void;
}) {
  const m = useMessages('organizationProfile').access.policy;
  const { form, pending } = controller;
  const hasSsoDetails =
    form.values.connectionIds.some(Boolean) ||
    controller.hasMoreConnections ||
    Boolean(onAddSso) ||
    Boolean(controller.inactiveSelectedConnection);

  return (
    <Section.Group>
      <Section.Header>
        <Section.Content>
          <Section.Title>{m.authenticationHeading}</Section.Title>
        </Section.Content>
      </Section.Header>
      <Section.Body>
        <Section.Row>
          <Radio.Group<AccessPolicyAuthKind>
            aria-label={m.authenticationHeading}
            value={form.values.authKind}
            disabled={pending}
            onValueChange={next => {
              if (next) {
                controller.setAuthKind(next);
              }
            }}
          >
            {controller.canSelectDefault ? (
              <Field.Root orientation='horizontal'>
                <Radio.Item value='default' />
                <Field.Content>
                  <Field.Label>{m.defaultAuthLabel}</Field.Label>
                  <Field.Description>{m.defaultAuthDescription}</Field.Description>
                </Field.Content>
              </Field.Root>
            ) : null}
            {controller.canSelectSso ? (
              <Field.Root orientation='horizontal'>
                <Radio.Item value='sso' />
                <Field.Content>
                  <Field.Label>{m.ssoAuthLabel}</Field.Label>
                  <Field.Description>{m.ssoAuthDescription}</Field.Description>
                  {hasSsoDetails ? (
                    <Field.Details>
                      <SsoConnectionsControls
                        controller={controller}
                        onAddSso={onAddSso}
                        onManageSso={onManageSso}
                      />
                    </Field.Details>
                  ) : null}
                </Field.Content>
              </Field.Root>
            ) : null}
          </Radio.Group>
        </Section.Row>
      </Section.Body>
    </Section.Group>
  );
}

function DirectoryEnrollmentControls({
  controller,
  onAddDirectory,
  onManageDirectory,
}: {
  controller: AccessPolicyFormController;
  onAddDirectory?: (onCreated: (directory: { id: string; enterpriseConnectionId: string }) => void) => void;
  onManageDirectory?: (directory: AccessDirectoryConnection, draft: AccessPolicyFormValues) => void;
}) {
  const m = useMessages('organizationProfile').access.policy;
  const { form, pending, availableDirectories } = controller;
  const selectedDirectory = availableDirectories.find(dir => dir.id === form.values.directoryId);

  if (availableDirectories.length === 0) {
    if (!onAddDirectory) {
      return null;
    }
    return (
      <div {...stylex.props(styles.row)}>
        <Button
          type='button'
          size='sm'
          variant='outline'
          color='neutral'
          disabled={pending}
          onClick={() => onAddDirectory(controller.selectCreatedDirectory)}
        >
          <Icon glyph={Plus} />
          {m.addDirectory}
        </Button>
      </div>
    );
  }

  return (
    <>
      <Field.Root disabled={pending}>
        <Field.Label>{m.directoryLabel}</Field.Label>
        <div {...stylex.props(styles.connectionSlotRow)}>
          <Select.Root
            value={form.values.directoryId || null}
            items={availableDirectories.map(dir => ({ value: dir.id, label: dir.name }))}
            onValueChange={next => {
              if (next) {
                form.setValue('directoryId', next);
              }
            }}
          >
            <Select.Trigger
              placeholder={m.selectDirectory}
              xstyle={styles.connectionSlotSelect}
            >
              {selectedDirectory
                ? () => (
                    <span {...stylex.props(styles.connectionName)}>
                      <Select.Media>
                        <AccessProviderIcon provider={selectedDirectory.provider} />
                      </Select.Media>
                      <span {...stylex.props(truncationStyles.singleLine)}>{selectedDirectory.name}</span>
                    </span>
                  )
                : undefined}
            </Select.Trigger>
            <Select.Popup>
              {availableDirectories.map(dir => (
                <Select.Item
                  key={dir.id}
                  value={dir.id}
                  label={dir.name}
                >
                  <Select.Media>
                    <AccessProviderIcon provider={dir.provider} />
                  </Select.Media>
                  <Select.Content>
                    <Select.Label>{dir.name}</Select.Label>
                  </Select.Content>
                  <Select.ItemIndicator />
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Root>
          {selectedDirectory && onManageDirectory ? (
            <Button
              type='button'
              size='md'
              variant='outline'
              color='neutral'
              shape='square'
              aria-label={m.manageDirectory}
              disabled={pending}
              onClick={() => onManageDirectory(selectedDirectory, controller.form.values)}
            >
              <Icon glyph={Cog6Teeth} />
            </Button>
          ) : null}
        </div>
      </Field.Root>
      <Text
        size='sm'
        xstyle={styles.nestedFieldLabel}
      >
        {m.fallbackLabel}
      </Text>
      <Radio.Group<'blocked' | 'request_access'>
        aria-label={m.fallbackLabel}
        value={form.values.fallback}
        disabled={pending}
        onValueChange={next => {
          if (next === 'blocked' || next === 'request_access') {
            form.setValue('fallback', next);
          }
        }}
      >
        <Field.Root orientation='horizontal'>
          <Radio.Item value='blocked' />
          <Field.Label>{m.fallbackBlocked}</Field.Label>
        </Field.Root>
        <Field.Root orientation='horizontal'>
          <Radio.Item value='request_access' />
          <Field.Label>{m.fallbackRequestAccess}</Field.Label>
        </Field.Root>
      </Radio.Group>
    </>
  );
}

function AccessPolicyEnrollmentSection({
  controller,
  onAddDirectory,
  onManageDirectory,
}: {
  controller: AccessPolicyFormController;
  onAddDirectory?: (onCreated: (directory: { id: string; enterpriseConnectionId: string }) => void) => void;
  onManageDirectory?: (directory: AccessDirectoryConnection, draft: AccessPolicyFormValues) => void;
}) {
  const access = useMessages('organizationProfile').access;
  const m = access.policy;
  const { form, pending } = controller;
  const isSso = form.values.authKind === 'sso';
  const hasDirectoryDetails = controller.availableDirectories.length > 0 || Boolean(onAddDirectory);

  return (
    <Section.Group>
      <Section.Header>
        <Section.Content>
          <Section.Title>{m.enrollmentHeading}</Section.Title>
        </Section.Content>
      </Section.Header>
      <Section.Body>
        <Section.Row>
          {isSso ? (
            <Radio.Group<'jit' | 'directory'>
              aria-label={m.enrollmentHeading}
              value={form.values.ssoProvisioning}
              disabled={pending}
              onValueChange={next => {
                if (next) {
                  controller.setSsoProvisioning(next);
                }
              }}
            >
              <Field.Root orientation='horizontal'>
                <Radio.Item value='jit' />
                <Field.Content>
                  <Field.Label>{access.joinAutomatically}</Field.Label>
                  <Field.Description>{m.joinAutomaticallyDescription}</Field.Description>
                </Field.Content>
              </Field.Root>
              {controller.canSelectDirectory ? (
                <Field.Root orientation='horizontal'>
                  <Radio.Item value='directory' />
                  <Field.Content>
                    <Field.Label>{access.directory}</Field.Label>
                    <Field.Description>{m.syncFromDirectoryDescription}</Field.Description>
                    {hasDirectoryDetails ? (
                      <Field.Details>
                        <DirectoryEnrollmentControls
                          controller={controller}
                          onAddDirectory={onAddDirectory}
                          onManageDirectory={onManageDirectory}
                        />
                      </Field.Details>
                    ) : null}
                  </Field.Content>
                </Field.Root>
              ) : (
                <Tooltip.Root>
                  <Tooltip.Trigger
                    xstyle={styles.disabledTooltipTrigger}
                    render={<div />}
                  >
                    <Field.Root
                      orientation='horizontal'
                      disabled
                    >
                      <Radio.Item
                        value='directory'
                        disabled
                      />
                      <Field.Content>
                        <Field.Label xstyle={styles.disabledText}>{access.directory}</Field.Label>
                        <Field.Description xstyle={styles.disabledText}>
                          {m.syncFromDirectoryDescription}
                        </Field.Description>
                      </Field.Content>
                    </Field.Root>
                  </Tooltip.Trigger>
                  <Tooltip.Popup>{m.syncFromDirectoryUnavailable}</Tooltip.Popup>
                </Tooltip.Root>
              )}
            </Radio.Group>
          ) : (
            <Radio.Group<EmailPolicyEnrollmentMode>
              aria-label={m.enrollmentHeading}
              value={form.values.emailEnrollmentMode}
              disabled={pending}
              onValueChange={next => {
                if (next) {
                  controller.setEmailEnrollmentMode(next);
                }
              }}
            >
              {controller.enabledEmailEnrollmentModes.includes('invitation_only') ? (
                <Field.Root orientation='horizontal'>
                  <Radio.Item value='invitation_only' />
                  <Field.Content>
                    <Field.Label>{access.invitationOnly}</Field.Label>
                    <Field.Description>{m.invitationOnlyDescription}</Field.Description>
                  </Field.Content>
                </Field.Root>
              ) : null}
              {controller.enabledEmailEnrollmentModes.includes('invite_automatically') ? (
                <Field.Root orientation='horizontal'>
                  <Radio.Item value='invite_automatically' />
                  <Field.Content>
                    <Field.Label>{access.inviteAutomatically}</Field.Label>
                    <Field.Description>{m.inviteAutomaticallyDescription}</Field.Description>
                  </Field.Content>
                </Field.Root>
              ) : null}
              {controller.enabledEmailEnrollmentModes.includes('request_access') ? (
                <Field.Root orientation='horizontal'>
                  <Radio.Item value='request_access' />
                  <Field.Content>
                    <Field.Label>{access.requestAccess}</Field.Label>
                    <Field.Description>{m.requestAccessDescription}</Field.Description>
                  </Field.Content>
                </Field.Root>
              ) : null}
            </Radio.Group>
          )}
        </Section.Row>
      </Section.Body>
    </Section.Group>
  );
}

function PolicyFooterActions({ controller }: { controller: AccessPolicyFormController }) {
  const access = useMessages('organizationProfile').access;
  const m = access.policy;
  const { mode, form, pending } = controller;
  const isSso = form.values.authKind === 'sso';

  if (mode === 'add' && isSso) {
    return (
      <>
        <SubmitButton
          key='save-draft'
          type='button'
          variant='outline'
          color='neutral'
          isPending={controller.submittingStatus === 'draft'}
          disabled={!controller.canSaveDraft || pending}
          onClick={() => controller.submitAs('draft')}
        >
          {m.saveAsDraft}
        </SubmitButton>
        <SubmitButton
          key='activate-policy'
          type='button'
          isPending={controller.submittingStatus === 'active'}
          disabled={!controller.canActivate || pending}
          onClick={() => controller.submitAs('active')}
        >
          {m.activatePolicy}
        </SubmitButton>
      </>
    );
  }

  if (mode === 'add') {
    return (
      <SubmitButton
        key='save-policy'
        type='button'
        isPending={form.isSubmitting}
        disabled={!controller.canActivate || pending}
        onClick={() => controller.submitAs('active')}
      >
        {m.savePolicy}
      </SubmitButton>
    );
  }

  return (
    <SubmitButton
      key='save-manage'
      type='button'
      isPending={form.isSubmitting}
      disabled={!controller.canSaveManage || pending}
      onClick={() => controller.submitAs(isSso ? (form.values.active ? 'active' : 'draft') : 'active')}
    >
      {access.setup.save}
    </SubmitButton>
  );
}

export function AccessPolicyFormView({
  mode,
  policy,
  draft,
  allPolicies,
  connections,
  model,
  verifiedOwnedDomains,
  onDomainOwned,
  onBack,
  onPolicyUpdated,
  onAddSso,
  onManageSso,
  onAddDirectory,
  onManageDirectory,
}: {
  mode: 'add' | 'manage';
  policy?: AccessPolicy;
  draft?: AccessPolicyFormValues;
  allPolicies: AccessPolicy[];
  connections: AccessConnection[];
  model: PolicyManageModel;
  verifiedOwnedDomains?: string[];
  onDomainOwned?: (domain: string) => void;
  onBack: () => void;
  onPolicyUpdated?: (updated: AccessPolicy) => void;
  onAddSso?: (onCreated: (connectionId: string) => void) => void;
  onManageSso?: (connectionId: string, draft: AccessPolicyFormValues) => void;
  onAddDirectory?: (onCreated: (directory: { id: string; enterpriseConnectionId: string }) => void) => void;
  onManageDirectory?: (directory: AccessDirectoryConnection, draft: AccessPolicyFormValues) => void;
}) {
  const access = useMessages('organizationProfile').access;
  const m = access.policy;
  const controller = useAccessPolicyFormController({
    mode,
    policy,
    draft,
    allPolicies,
    connections,
    model,
    verifiedOwnedDomains,
    onDomainOwned,
    onBack,
    onPolicyUpdated,
  });
  const { form, pending } = controller;
  const isSso = form.values.authKind === 'sso';

  return (
    <Panel.Root
      back={{ label: access.title, onClick: onBack, disabled: pending }}
      render={<div {...themeProps('organization-profile-access-panel')} />}
    >
      <Panel.Body>
        <Panel.Title>{mode === 'add' ? m.addTitle : m.manageTitle}</Panel.Title>
        <Panel.Sections
          render={
            <Form
              id={form.id}
              onSubmit={form.handleSubmit}
            />
          }
        >
          {form.error ? (
            <Banner.Root
              color='negative'
              role='alert'
            >
              <Banner.Content>
                <Banner.Label>{form.error}</Banner.Label>
              </Banner.Content>
            </Banner.Root>
          ) : null}
          <Section.Root>
            {mode === 'manage' && isSso ? (
              <Section.Group>
                <Section.Header>
                  <Section.Content>
                    <Section.Title>{m.statusHeading}</Section.Title>
                  </Section.Content>
                </Section.Header>
                <Section.Body>
                  <Section.Row>
                    <Field.Root
                      orientation='horizontal'
                      disabled={pending}
                    >
                      <Switch
                        aria-label={m.statusHeading}
                        checked={form.values.active}
                        onChange={event => form.setValue('active', event.target.checked)}
                      />
                      <Field.Label>{form.values.active ? access.active : access.inactive}</Field.Label>
                    </Field.Root>
                  </Section.Row>
                </Section.Body>
              </Section.Group>
            ) : null}
            <AccessPolicyDomainsSection controller={controller} />
            <AccessPolicyAuthSection
              controller={controller}
              onAddSso={onAddSso}
              onManageSso={onManageSso}
            />
            <AccessPolicyEnrollmentSection
              controller={controller}
              onAddDirectory={onAddDirectory}
              onManageDirectory={onManageDirectory}
            />
          </Section.Root>
        </Panel.Sections>
      </Panel.Body>
      <Panel.Footer>
        <PolicyFooterActions controller={controller} />
      </Panel.Footer>
      <AddDomainDialog controller={controller} />
      <VerifyOwnershipDialog controller={controller} />
      <VerifyAssociationDialog controller={controller} />
    </Panel.Root>
  );
}
