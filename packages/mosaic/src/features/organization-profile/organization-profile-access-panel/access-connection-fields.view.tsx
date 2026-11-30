import { useMergeRefs } from '@floating-ui/react';
import * as stylex from '@stylexjs/stylex';
import type { Ref } from 'react';

import { Badge } from '../../../components/badge';
import { Button } from '../../../components/button';
import { CopyButton } from '../../../components/copy-button';
import { Field } from '../../../components/field';
import type { UseFormResult } from '../../../components/form';
import { Input } from '../../../components/input';
import { InputGroup } from '../../../components/input-group';
import { PasswordInput } from '../../../components/password-input';
import { SegmentedControl } from '../../../components/segmented-control';
import { Table } from '../../../components/table';
import { useMessages } from '../../../localization';
import { FileUpload } from '../../../primitives/file-upload';
import { styles } from './access.styles';
import type { AccessConnection, AccessProvider, ConnectionConfiguration, ConnectionKind } from './access.types';
import { connectionAttributes } from './access.utils';
import { AccessCopyField, StepTitle } from './access-fields.view';

type ConnectionFieldsController = { form: UseFormResult<ConnectionConfiguration>; pending: boolean };

export function ConnectionInput({
  controller,
  name,
  label,
  type = 'text',
  readOnly,
  inputRef,
}: {
  controller: ConnectionFieldsController;
  name:
    | 'name'
    | 'metadataUrl'
    | 'signOnUrl'
    | 'issuer'
    | 'certificate'
    | 'clientId'
    | 'tokenUrl'
    | 'userInfoUrl'
    | 'subjectEmail';
  readOnly?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  label: string;
  type?: 'text' | 'url' | 'email';
}) {
  const m = useMessages('organizationProfile').access;
  const { ref, ...field } = controller.form.register(name);
  const mergedRef = useMergeRefs([ref, inputRef]);
  return (
    <Field.Root
      disabled={controller.pending}
      xstyle={name === 'metadataUrl' && styles.metadataInput}
    >
      <Field.Label>{label}</Field.Label>
      <Input
        readOnly={readOnly}
        type={type}
        placeholder={name === 'metadataUrl' ? m.pasteUrl : undefined}
        ref={mergedRef}
        {...field}
      />
    </Field.Root>
  );
}

export function GoogleDirectoryCredentials({ controller }: { controller: ConnectionFieldsController }) {
  const m = useMessages('organizationProfile').access;
  return (
    <>
      <ConnectionInput
        controller={controller}
        name='subjectEmail'
        label={m.subjectEmail}
        type='email'
      />
      <ConnectionFileField
        controller={controller}
        name='serviceAccountFile'
        label={m.serviceAccount}
        accept='.json,application/json'
      />
    </>
  );
}

export function SsoConnectValues({
  oidc,
  connection,
}: {
  oidc: boolean;
  connection?: Pick<AccessConnection, 'redirectUri' | 'signOnUrl' | 'audience'> | null;
}) {
  const m = useMessages('organizationProfile').access;
  return (
    <>
      {oidc ? (
        <AccessCopyField
          label={m.redirectUri}
          value={connection?.redirectUri ?? ''}
        />
      ) : (
        <>
          <AccessCopyField
            label={m.signOnUrl}
            value={connection?.signOnUrl ?? ''}
          />
          <AccessCopyField
            label={m.audience}
            value={connection?.audience ?? ''}
          />
        </>
      )}
    </>
  );
}

export function SsoMetadataFields({
  controller,
  showInstructions = false,
}: {
  controller: ConnectionFieldsController & { onModeChange: (value: ConnectionConfiguration['mode']) => void };
  showInstructions?: boolean;
}) {
  const m = useMessages('organizationProfile').access;
  const oidc = controller.form.values.provider === 'oidc';
  const titles = {
    metadata: controller.form.values.provider === 'okta' ? m.oktaMetadataHeading : m.metadataHeading,
    file: m.metadataFile,
    manual: m.manual,
  };
  return (
    <>
      {oidc ? (
        <>
          <ConnectionInput
            controller={controller}
            name='clientId'
            label={m.clientId}
          />
          <Field.Root disabled={controller.pending}>
            <Field.Label>{m.clientSecret}</Field.Label>
            <PasswordInput
              showPasswordLabel={m.showClientSecret}
              hidePasswordLabel={m.hideClientSecret}
              {...controller.form.register('clientSecret')}
            />
          </Field.Root>
        </>
      ) : null}
      <SegmentedControl.Root
        value={controller.form.values.mode}
        onValueChange={value => {
          if (value === 'metadata' || value === 'file' || value === 'manual') {
            controller.onModeChange(value);
          }
        }}
        xstyle={styles.fit}
        aria-label={m.configure}
      >
        <SegmentedControl.Item value='metadata'>{m.metadata}</SegmentedControl.Item>
        {!oidc ? <SegmentedControl.Item value='file'>{m.metadataFile}</SegmentedControl.Item> : null}
        <SegmentedControl.Item value='manual'>{m.manual}</SegmentedControl.Item>
      </SegmentedControl.Root>
      <div {...stylex.props(styles.headingGroup)}>
        <StepTitle
          description={
            showInstructions && controller.form.values.mode === 'metadata' && controller.form.values.provider === 'okta'
              ? m.oktaMetadataInstructions
              : undefined
          }
        >
          {titles[controller.form.values.mode]}
        </StepTitle>
      </div>
      {controller.form.values.mode === 'metadata' ? (
        <ConnectionInput
          controller={controller}
          name='metadataUrl'
          label={oidc ? m.discoveryUrl : m.metadataUrl}
          type='url'
        />
      ) : null}
      {controller.form.values.mode === 'file' ? (
        <ConnectionFileField
          controller={controller}
          name='metadataFile'
          label={m.file}
          accept='.xml,text/xml,application/xml'
        />
      ) : null}
      {controller.form.values.mode === 'manual' ? (
        <>
          <ConnectionInput
            controller={controller}
            name='signOnUrl'
            label={m.signOnUrl}
            type='url'
          />
          {oidc ? (
            <>
              <ConnectionInput
                controller={controller}
                name='tokenUrl'
                label={m.tokenUrl}
                type='url'
              />
              <ConnectionInput
                controller={controller}
                name='userInfoUrl'
                label={m.userInfoUrl}
                type='url'
              />
            </>
          ) : (
            <>
              <ConnectionInput
                controller={controller}
                name='issuer'
                label={m.issuer}
              />
              <ConnectionInput
                controller={controller}
                name='certificate'
                label={m.certificate}
              />
            </>
          )}
        </>
      ) : null}
    </>
  );
}

function ConnectionFileField({
  controller: { form, pending },
  name,
  label,
  accept,
}: {
  controller: ConnectionFieldsController;
  name: 'serviceAccountFile' | 'metadataFile';
  label: string;
  accept: string;
}) {
  const m = useMessages('organizationProfile').access;
  const file = form.values[name];
  const inputId = `${form.id}-${name}`;
  const feedback = form.fields[name].feedback;
  return (
    <Field.Root
      disabled={pending}
      invalid={feedback?.type === 'error'}
    >
      <Field.Label htmlFor={inputId}>{label}</Field.Label>
      <FileUpload.Root
        inputId={inputId}
        value={file ? [file] : []}
        accept={accept}
        disabled={pending}
        onValueChange={([selected]) => {
          form.setValue(name, selected ?? null);
          form.touch(name);
        }}
      >
        <FileUpload.Trigger
          render={
            <Button
              variant='outline'
              color='neutral'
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

export function ConnectionAttributesTable({ kind, provider }: { kind: ConnectionKind; provider: AccessProvider }) {
  const m = useMessages('organizationProfile').access;
  const attributes = connectionAttributes(kind, provider);

  return (
    <Table.Root aria-label={m.attributes}>
      <Table.Header>
        <Table.Column>{kind === 'sso' ? m.attributeName : m.fromProvider}</Table.Column>
        <Table.Column>{kind === 'sso' ? m.attributeRole : m.mapsTo}</Table.Column>
      </Table.Header>
      <Table.Body
        items={attributes}
        itemToStringValue={item => item.name}
      >
        {item => (
          <Table.Row key={item.name}>
            <Table.Cell>
              {item.name}{' '}
              {kind === 'sso' ? (
                <Badge color={item.field === 'email' ? 'warning' : 'neutral'}>
                  {item.field === 'email' ? m.required : m.optional}
                </Badge>
              ) : null}
            </Table.Cell>
            <Table.Cell>
              {kind === 'sso' && provider === 'okta' ? (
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
