import * as stylex from '@stylexjs/stylex';
import type { KeyboardEvent, ReactNode } from 'react';
import { useState } from 'react';

import { Badge } from '../../../components/badge';
import { Button, SubmitButton } from '../../../components/button';
import { CopyButton } from '../../../components/copy-button';
import { EmptyState } from '../../../components/empty-state';
import { Field } from '../../../components/field';
import type { FieldFeedback, TextFieldName, UseFormResult } from '../../../components/form';
import { Icon } from '../../../components/icon';
import { Input } from '../../../components/input';
import { InputGroup } from '../../../components/input-group';
import { PasswordInput } from '../../../components/password-input';
import { Section } from '../../../components/section';
import { SegmentedControl } from '../../../components/segmented-control';
import { Select } from '../../../components/select';
import { Span } from '../../../components/span';
import { Switch } from '../../../components/switch';
import { Table } from '../../../components/table';
import { Textarea } from '../../../components/textarea';
import { ArrowRight } from '../../../icons/glyphs/arrow-right';
import { Globe } from '../../../icons/glyphs/globe';
import { Grip } from '../../../icons/glyphs/grip';
import { InformationCircle } from '../../../icons/glyphs/information-circle';
import { Users } from '../../../icons/glyphs/users';
import { fill, useMessages } from '../../../localization';
import { FileUpload } from '../../../primitives/file-upload';
import type { MosaicStyleProps } from '../../../props';
import { iconAlign } from '../../../styles/icon-align.styles';
import { rtl } from '../../../styles/rtl.styles';
import { colors, tabularNumbersStyle } from '../../../styles/typography.styles';
import { connectionAttributes } from './access-connection-setup.utils';
import { StepHeading } from './access-connection-setup.view';
import { styles } from './organization-profile-access-panel.styles';
import type {
  DirectoryCreatedConnection,
  DirectoryGroupRoleMapping,
  DirectoryRoleOption,
  DirectorySetupValues,
  SsoMetadataMode,
  SsoSetupValues,
} from './organization-profile-access-panel.types';

export function CopyField({ label, value, xstyle }: { label: string; value: string } & MosaicStyleProps) {
  const m = useMessages('organizationProfile').access.setup;
  return (
    <Field.Root xstyle={xstyle}>
      <Field.Label>{label}</Field.Label>
      <InputGroup.Root>
        <InputGroup.Input
          readOnly
          value={value}
        />
        <InputGroup.End>
          <CopyButton
            value={value}
            disabled={!value}
            label={m.copy}
            copiedLabel={m.copied}
          />
        </InputGroup.End>
      </InputGroup.Root>
    </Field.Root>
  );
}

export function FileField({
  id,
  label,
  accept,
  file,
  disabled,
  feedback,
  onSelect,
}: {
  id: string;
  label: string;
  accept: string;
  file: File | null;
  disabled: boolean;
  feedback?: FieldFeedback;
  onSelect: (file: File | null) => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  return (
    <Field.Root
      disabled={disabled}
      invalid={feedback?.type === 'error'}
    >
      <Field.Label htmlFor={id}>{label}</Field.Label>
      <FileUpload.Root
        inputId={id}
        value={file ? [file] : []}
        accept={accept}
        disabled={disabled}
        onValueChange={([selected]) => onSelect(selected ?? null)}
      >
        <FileUpload.Trigger
          render={
            <Button
              variant='outline'
              color='neutral'
              size='sm'
            />
          }
        >
          {m.chooseFile}
        </FileUpload.Trigger>
      </FileUpload.Root>
      {file ? <Field.Description>{file.name}</Field.Description> : null}
      <Field.Feedback feedback={feedback} />
    </Field.Root>
  );
}

export function AttributesTable({ kind, provider }: { kind: 'sso' | 'directory'; provider: string }) {
  const m = useMessages('organizationProfile').access.setup;
  const rows = connectionAttributes(kind, provider);

  if (kind === 'directory') {
    return (
      <Table.Root aria-label={m.directoryAttributesTitle}>
        <Table.Header>
          <Table.Column>{m.clerkAttribute}</Table.Column>
          <Table.Column>{m.scimAttribute}</Table.Column>
        </Table.Header>
        <Table.Body
          items={rows}
          itemToStringValue={item => item.name}
        >
          {item => (
            <Table.Row key={item.name}>
              <Table.Cell>{m[item.field]}</Table.Cell>
              <Table.Cell>
                <Span xstyle={styles.monoText}>{item.name}</Span>
              </Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
    );
  }

  return (
    <Table.Root aria-label={m.attributeStatements}>
      <Table.Header>
        <Table.Column>{m.attributeName}</Table.Column>
        <Table.Column>{m.attributeRole}</Table.Column>
      </Table.Header>
      <Table.Body
        items={rows}
        itemToStringValue={item => item.name}
      >
        {item => (
          <Table.Row key={item.name}>
            <Table.Cell>
              <span {...stylex.props(styles.row)}>
                {item.name}
                <Badge color={item.field === 'email' ? 'warning' : 'neutral'}>
                  {item.field === 'email' ? m.required : m.optional}
                </Badge>
              </span>
            </Table.Cell>
            <Table.Cell>
              {provider === 'saml_okta' ? (
                <InputGroup.Root>
                  <InputGroup.Input
                    aria-label={item.name}
                    readOnly
                    value={item.expression}
                  />
                  <InputGroup.End>
                    <CopyButton
                      value={item.expression}
                      label={m.copy}
                      copiedLabel={m.copied}
                    />
                  </InputGroup.End>
                </InputGroup.Root>
              ) : (
                m[item.field]
              )}
            </Table.Cell>
          </Table.Row>
        )}
      </Table.Body>
    </Table.Root>
  );
}

interface RegisteredTextField<K extends string> {
  name: K;
  value: string;
  onChange: (event: { target: { value: string } }) => void;
  onBlur: () => void;
  ref: (element: HTMLElement | null) => void;
}

export interface SsoFieldsForm {
  id: string;
  values: SsoSetupValues;
  register: (name: TextFieldName<SsoSetupValues>) => RegisteredTextField<string>;
  onSelectMetadataFile: (file: File | null) => void;
}

export interface DirectoryFieldsForm {
  id: string;
  values: DirectorySetupValues;
  fields: Pick<UseFormResult<DirectorySetupValues>['fields'], 'serviceAccountFile'>;
  register: (name: TextFieldName<DirectorySetupValues>) => RegisteredTextField<string>;
  onSelectServiceAccountFile: (file: File | null) => void;
}

function SsoMetadataManualFields({
  form,
  isOidc,
  pending,
  hasCertificate,
}: {
  form: SsoFieldsForm;
  isOidc: boolean;
  pending: boolean;
  hasCertificate?: boolean;
}) {
  const m = useMessages('organizationProfile').access.setup;

  if (isOidc) {
    return (
      <>
        <Field.Root disabled={pending}>
          <Field.Label>{m.signOnUrl}</Field.Label>
          <Input
            type='url'
            placeholder={m.pasteUrl}
            {...form.register('signOnUrl')}
          />
        </Field.Root>
        <Field.Root disabled={pending}>
          <Field.Label>{m.tokenUrl}</Field.Label>
          <Input
            type='url'
            placeholder={m.pasteUrl}
            {...form.register('tokenUrl')}
          />
        </Field.Root>
        <Field.Root disabled={pending}>
          <Field.Label>{m.userInfoUrl}</Field.Label>
          <Input
            type='url'
            placeholder={m.pasteUrl}
            {...form.register('userInfoUrl')}
          />
        </Field.Root>
      </>
    );
  }

  return (
    <>
      <Field.Root disabled={pending}>
        <Field.Label>{m.signOnUrl}</Field.Label>
        <Input
          type='url'
          placeholder={m.pasteUrl}
          {...form.register('signOnUrl')}
        />
      </Field.Root>
      <Field.Root disabled={pending}>
        <Field.Label>{m.issuer}</Field.Label>
        <Input {...form.register('issuer')} />
      </Field.Root>
      <Field.Root disabled={pending}>
        <Field.Label>{m.certificate}</Field.Label>
        <Textarea
          rows={4}
          placeholder={hasCertificate ? m.certificatePlaceholder : undefined}
          {...form.register('certificate')}
        />
      </Field.Root>
    </>
  );
}

export function SsoMetadataFields({
  form,
  isOidc,
  pending,
  isEditing = false,
  hasCertificate = false,
  onModeChange,
}: {
  form: SsoFieldsForm;
  isOidc: boolean;
  pending: boolean;
  isEditing?: boolean;
  hasCertificate?: boolean;
  onModeChange: (mode: SsoMetadataMode) => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const mode = form.values.mode;

  return (
    <>
      {isOidc ? (
        <>
          <Field.Root disabled={pending}>
            <Field.Label>{m.clientId}</Field.Label>
            <Input {...form.register('clientId')} />
          </Field.Root>
          <Field.Root disabled={pending}>
            <Field.Label>{m.clientSecret}</Field.Label>
            <PasswordInput
              placeholder={isEditing ? m.clientSecretPlaceholder : undefined}
              showPasswordLabel={m.showClientSecret}
              hidePasswordLabel={m.hideClientSecret}
              {...form.register('clientSecret')}
            />
          </Field.Root>
        </>
      ) : null}
      <SegmentedControl.Root<SsoMetadataMode>
        fullWidth
        value={mode}
        disabled={pending}
        onValueChange={next => {
          if (next) {
            onModeChange(next);
          }
        }}
      >
        <SegmentedControl.Item value='metadata'>{m.metadataTab}</SegmentedControl.Item>
        {!isOidc ? <SegmentedControl.Item value='file'>{m.fileTab}</SegmentedControl.Item> : null}
        <SegmentedControl.Item value='manual'>{m.manualTab}</SegmentedControl.Item>
      </SegmentedControl.Root>
      {mode === 'metadata' ? (
        <Field.Root disabled={pending}>
          <Field.Label>{isOidc ? m.discoveryUrl : m.metadataUrl}</Field.Label>
          <Input
            type='url'
            placeholder={m.pasteUrl}
            {...form.register('metadataUrl')}
          />
        </Field.Root>
      ) : mode === 'file' ? (
        <FileField
          id={`${form.id}-metadata-file`}
          label={m.metadataFile}
          accept='.xml,text/xml,application/xml'
          file={form.values.metadataFile}
          disabled={pending}
          onSelect={form.onSelectMetadataFile}
        />
      ) : (
        <SsoMetadataManualFields
          form={form}
          isOidc={isOidc}
          pending={pending}
          hasCertificate={isEditing && hasCertificate}
        />
      )}
    </>
  );
}

function CredentialsFieldList({
  contained,
  items,
}: {
  contained: boolean;
  items: Array<{ key: string; content: ReactNode } | null>;
}) {
  const visible = items.filter((item): item is { key: string; content: ReactNode } => item !== null);
  if (!contained) {
    return (
      <>
        {visible.map(item => (
          <div key={item.key}>{item.content}</div>
        ))}
      </>
    );
  }
  return (
    <Section.Body>
      {visible.map(item => (
        <Section.Row key={item.key}>{item.content}</Section.Row>
      ))}
    </Section.Body>
  );
}

export function DirectoryCredentialsFields({
  nameField,
  form,
  configured,
  token,
  pending,
  isSaving,
  isRotating,
  canGenerateToken = false,
  isEditing = false,
  contained = false,
  showTokenNotice = false,
  credentialsConfigured = null,
  onGenerateToken,
  onRotateToken,
  onUpdateCredentials,
  canUpdateCredentials = false,
}: {
  nameField?: ReactNode;
  form: DirectoryFieldsForm;
  configured: DirectoryCreatedConnection | null;
  token: string | null;
  pending: boolean;
  isSaving: boolean;
  isRotating: boolean;
  canGenerateToken?: boolean;
  isEditing?: boolean;
  contained?: boolean;
  showTokenNotice?: boolean;
  credentialsConfigured?: boolean | null;
  onGenerateToken?: () => void;
  onRotateToken: () => void;
  onUpdateCredentials?: () => void;
  canUpdateCredentials?: boolean;
}) {
  const m = useMessages('organizationProfile').access.setup;

  if (form.values.provider === 'google') {
    const locked = pending || (!isEditing && configured !== null);
    return (
      <CredentialsFieldList
        contained={contained}
        items={[
          nameField ? { key: 'name', content: nameField } : null,
          {
            key: 'subject-email',
            content: (
              <>
                {isEditing && credentialsConfigured ? (
                  <div {...stylex.props(styles.row)}>
                    <Badge color='positive'>{m.credentialsConfigured}</Badge>
                  </div>
                ) : null}
                <Field.Root disabled={locked}>
                  <Field.Label>{m.subjectEmail}</Field.Label>
                  <Input
                    type='email'
                    {...form.register('subjectEmail')}
                  />
                </Field.Root>
              </>
            ),
          },
          {
            key: 'service-account',
            content: (
              <>
                <FileField
                  id={`${form.id}-service-account`}
                  label={m.serviceAccount}
                  accept='.json,application/json'
                  file={form.values.serviceAccountFile}
                  disabled={locked}
                  feedback={form.fields.serviceAccountFile.feedback}
                  onSelect={form.onSelectServiceAccountFile}
                />
                {isEditing && onUpdateCredentials ? (
                  <div {...stylex.props(styles.row)}>
                    <SubmitButton
                      type='button'
                      size='sm'
                      variant='outline'
                      color='neutral'
                      isPending={isRotating}
                      disabled={pending || !canUpdateCredentials}
                      onClick={onUpdateCredentials}
                    >
                      {m.updateCredentials}
                    </SubmitButton>
                  </div>
                ) : null}
              </>
            ),
          },
        ]}
      />
    );
  }

  return (
    <CredentialsFieldList
      contained={contained}
      items={[
        nameField ? { key: 'name', content: nameField } : null,
        {
          key: 'scim-endpoint',
          content: (
            <CopyField
              label={m.scimEndpoint}
              value={configured?.endpointUrl ?? ''}
            />
          ),
        },
        {
          key: 'bearer-token',
          content: (
            <div>
              <div {...stylex.props(styles.tokenRow)}>
                <CopyField
                  label={m.bearerToken}
                  value={token ?? ''}
                  xstyle={styles.grow}
                />
                <SubmitButton
                  type='button'
                  size='md'
                  variant='outline'
                  color='neutral'
                  isPending={configured ? isRotating : isSaving}
                  disabled={configured ? pending : !canGenerateToken}
                  onClick={configured ? onRotateToken : onGenerateToken}
                >
                  {m.generateToken}
                </SubmitButton>
              </div>
              {showTokenNotice ? (
                <div {...stylex.props(styles.tokenNotice)}>
                  <Icon
                    glyph={InformationCircle}
                    xstyle={iconAlign.text}
                  />
                  <span>{m.tokenNotice}</span>
                </div>
              ) : null}
            </div>
          ),
        },
      ]}
    />
  );
}

const UNASSIGNED_ROLE_VALUE = '__unassigned__';

type RoleMappingTableRow =
  | { kind: 'mapped'; id: string; name: string; roleKey: string; index: number }
  | { kind: 'unmapped'; id: string; name: string }
  | { kind: 'everyone'; id: '__everyone__' };

function RoleArrowCell({ xstyle }: { xstyle?: stylex.StyleXStyles }) {
  return (
    <Table.Cell
      align='center'
      xstyle={xstyle}
    >
      <Icon
        glyph={ArrowRight}
        xstyle={[colors['foreground-secondary'], rtl.mirror]}
      />
    </Table.Cell>
  );
}

type MappedRoleMappingRow = Extract<RoleMappingTableRow, { kind: 'mapped' }>;

function MappedGroupRow({
  row,
  dragIndex,
  overIndex,
  disabled,
  roleItems,
  onSetGroupRole,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  onKeyDown,
}: {
  row: MappedRoleMappingRow;
  dragIndex: number | null;
  overIndex: number | null;
  disabled: boolean;
  roleItems: Array<{ value: string; label: string; description?: string }>;
  onSetGroupRole: (groupId: string, roleKey: string) => void;
  onDragStart: (index: number) => void;
  onDragOver: (index: number) => void;
  onDragLeave: (index: number) => void;
  onDrop: (index: number) => void;
  onDragEnd: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const isDragging = dragIndex === row.index;
  const dropPosition =
    overIndex === row.index && dragIndex !== null && dragIndex !== row.index
      ? dragIndex > row.index
        ? 'before'
        : 'after'
      : null;
  const dropCellStyle =
    dropPosition === 'before'
      ? styles.dropTargetBeforeCell
      : dropPosition === 'after'
        ? styles.dropTargetAfterCell
        : undefined;

  return (
    <Table.Row
      data-drop-position={dropPosition ?? undefined}
      xstyle={[isDragging && styles.draggingRow, dropPosition !== null && styles.dropTargetRow]}
      onDragOver={event => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        onDragOver(row.index);
      }}
      onDragLeave={event => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
          onDragLeave(row.index);
        }
      }}
      onDrop={event => {
        event.preventDefault();
        onDrop(row.index);
      }}
    >
      <Table.Cell xstyle={dropCellStyle}>
        <span {...stylex.props(styles.priorityCell, tabularNumbersStyle.enabled)}>
          <Button
            type='button'
            size='xs'
            variant='ghost'
            color='neutral'
            shape='square'
            disabled={disabled}
            draggable={!disabled}
            aria-label={fill(m.reorderGroup, { group: row.name })}
            xstyle={styles.dragHandle}
            onDragStart={event => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', String(row.index));
              const tr = event.currentTarget.closest('tr');
              if (tr && typeof event.dataTransfer.setDragImage === 'function') {
                const rect = tr.getBoundingClientRect();
                event.dataTransfer.setDragImage(tr, event.clientX - rect.left, event.clientY - rect.top);
              }
              onDragStart(row.index);
            }}
            onDragEnd={onDragEnd}
            onKeyDown={onKeyDown}
          >
            <Icon glyph={Grip} />
          </Button>
          <span>{row.index + 1}</span>
        </span>
      </Table.Cell>
      <Table.Cell xstyle={dropCellStyle}>{row.name}</Table.Cell>
      <RoleArrowCell xstyle={dropCellStyle} />
      <Table.Cell xstyle={dropCellStyle}>
        <Field.Root disabled={disabled}>
          <Select.Root
            value={row.roleKey}
            items={roleItems}
            onValueChange={next => {
              onSetGroupRole(row.id, !next || next === UNASSIGNED_ROLE_VALUE ? '' : next);
            }}
          >
            <Select.Trigger aria-label={row.name} />
            <Select.Popup />
          </Select.Root>
        </Field.Root>
      </Table.Cell>
    </Table.Row>
  );
}

function DirectoryRoleMappingTable({
  groups,
  roles,
  defaultRoleName,
  roleMappings,
  disabled,
  onSetGroupRole,
  onMoveGroupRole,
}: {
  groups: Array<{ id: string; name: string }>;
  roles: DirectoryRoleOption[];
  defaultRoleName?: string;
  roleMappings: DirectoryGroupRoleMapping[];
  disabled: boolean;
  onSetGroupRole: (groupId: string, roleKey: string) => void;
  onMoveGroupRole: (from: number, to: number) => void;
}) {
  const access = useMessages('organizationProfile').access;
  const m = access.setup;
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const groupsById = new Map(groups.map(group => [group.id, group]));
  const mappedIds = new Set(roleMappings.map(mapping => mapping.groupId));

  const mappedRows: RoleMappingTableRow[] = roleMappings.flatMap((mapping, index) => {
    const group = groupsById.get(mapping.groupId);
    if (!group) {
      return [];
    }
    return [{ kind: 'mapped', id: group.id, name: group.name, roleKey: mapping.roleKey, index }];
  });

  const unmappedRows: RoleMappingTableRow[] = groups
    .filter(group => !mappedIds.has(group.id))
    .map(group => ({ kind: 'unmapped', id: group.id, name: group.name }));

  const tableRows: RoleMappingTableRow[] = [...mappedRows, ...unmappedRows, { kind: 'everyone', id: '__everyone__' }];

  const roleItems = [
    { value: UNASSIGNED_ROLE_VALUE, label: m.unassigned },
    ...[...roles]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(role => ({ value: role.key, label: role.name, description: role.description })),
  ];

  const defaultRoleItems = [{ value: '__default__', label: defaultRoleName ?? m.unassigned }];

  const endDrag = () => {
    setDragIndex(null);
    setOverIndex(null);
  };

  const handleReorderKeyDown = (index: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowUp' && index > 0) {
      event.preventDefault();
      onMoveGroupRole(index, index - 1);
    } else if (event.key === 'ArrowDown' && index < mappedRows.length - 1) {
      event.preventDefault();
      onMoveGroupRole(index, index + 1);
    }
  };

  return (
    <Table.Root aria-label={m.rolesTitle}>
      <Table.Header>
        <Table.Column width='4.5rem'>{m.priority}</Table.Column>
        <Table.Column>{m.directoryGroup}</Table.Column>
        <Table.Column width='2rem' />
        <Table.Column width='42%'>{m.role}</Table.Column>
      </Table.Header>
      <Table.Body
        items={tableRows}
        itemToStringValue={row => (row.kind === 'everyone' ? access.everyoneElse : row.name)}
      >
        {row => {
          if (row.kind === 'everyone') {
            return (
              <Table.Row
                key={row.id}
                xstyle={styles.subtleRow}
              >
                <Table.Cell>
                  <span {...stylex.props(styles.priorityCell, tabularNumbersStyle.enabled)}>
                    <Icon glyph={Globe} />
                  </span>
                </Table.Cell>
                <Table.Cell>{access.everyoneElse}</Table.Cell>
                <RoleArrowCell />
                <Table.Cell>
                  <Field.Root disabled>
                    <Select.Root
                      value='__default__'
                      items={defaultRoleItems}
                    >
                      <Select.Trigger aria-label={access.everyoneElse} />
                      <Select.Popup />
                    </Select.Root>
                  </Field.Root>
                </Table.Cell>
              </Table.Row>
            );
          }

          if (row.kind === 'mapped') {
            return (
              <MappedGroupRow
                key={row.id}
                row={row}
                dragIndex={dragIndex}
                overIndex={overIndex}
                disabled={disabled}
                roleItems={roleItems}
                onSetGroupRole={onSetGroupRole}
                onDragStart={setDragIndex}
                onDragOver={setOverIndex}
                onDragLeave={index => setOverIndex(current => (current === index ? null : current))}
                onDrop={targetIndex => {
                  if (dragIndex !== null) {
                    onMoveGroupRole(dragIndex, targetIndex);
                  }
                  endDrag();
                }}
                onDragEnd={endDrag}
                onKeyDown={handleReorderKeyDown(row.index)}
              />
            );
          }

          return (
            <Table.Row key={row.id}>
              <Table.Cell />
              <Table.Cell>{row.name}</Table.Cell>
              <RoleArrowCell />
              <Table.Cell>
                <Field.Root disabled={disabled}>
                  <Select.Root
                    value={UNASSIGNED_ROLE_VALUE}
                    items={roleItems}
                    onValueChange={next => {
                      onSetGroupRole(row.id, !next || next === UNASSIGNED_ROLE_VALUE ? '' : next);
                    }}
                  >
                    <Select.Trigger aria-label={row.name} />
                    <Select.Popup />
                  </Select.Root>
                </Field.Root>
              </Table.Cell>
            </Table.Row>
          );
        }}
      </Table.Body>
    </Table.Root>
  );
}

export function DirectoryRoleMappingSection({
  groups,
  roles,
  defaultRoleName,
  roleMappings,
  syncGroups,
  disabled,
  headerVariant = 'step',
  onToggleSync,
  onSetGroupRole,
  onMoveGroupRole,
}: {
  groups: Array<{ id: string; name: string }>;
  roles: DirectoryRoleOption[];
  defaultRoleName?: string;
  roleMappings: DirectoryGroupRoleMapping[];
  syncGroups: boolean;
  disabled: boolean;
  headerVariant?: 'step' | 'section';
  onToggleSync: (checked: boolean) => void;
  onSetGroupRole: (groupId: string, roleKey: string) => void;
  onMoveGroupRole: (from: number, to: number) => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const syncToggle = (
    <Field.Root
      orientation='horizontal'
      disabled={disabled}
      xstyle={styles.rolesToggle}
    >
      <Field.Label>{m.syncRoles}</Field.Label>
      <Switch
        checked={syncGroups}
        onChange={event => onToggleSync(event.target.checked)}
      />
    </Field.Root>
  );
  const body =
    groups.length === 0 ? (
      <EmptyState.Root>
        <EmptyState.Icon glyph={Users} />
        <EmptyState.Label>{m.noGroupsTitle}</EmptyState.Label>
        <EmptyState.Description>{m.noGroupsDescription}</EmptyState.Description>
      </EmptyState.Root>
    ) : (
      <DirectoryRoleMappingTable
        groups={groups}
        roles={roles}
        defaultRoleName={defaultRoleName}
        roleMappings={roleMappings}
        disabled={disabled}
        onSetGroupRole={onSetGroupRole}
        onMoveGroupRole={onMoveGroupRole}
      />
    );

  if (headerVariant === 'section') {
    return (
      <Section.Group>
        <Section.Header>
          <Section.Content>
            <Section.Title>{m.rolesTitle}</Section.Title>
          </Section.Content>
          <Section.Actions>{syncToggle}</Section.Actions>
        </Section.Header>
        {body}
      </Section.Group>
    );
  }

  return (
    <div {...stylex.props(styles.stepStack)}>
      <div {...stylex.props(styles.rolesHeader)}>
        <StepHeading
          title={m.rolesTitle}
          description={m.rolesDescription}
        />
        {syncToggle}
      </div>
      {body}
    </div>
  );
}
