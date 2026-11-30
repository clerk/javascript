import { useMergeRefs } from '@floating-ui/react';
import { useRef } from 'react';

import { Badge } from '../../../components/badge';
import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { DataList } from '../../../components/data-list';
import { Dialog } from '../../../components/dialog';
import { Field } from '../../../components/field';
import { Input } from '../../../components/input';
import { useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { styles } from './access.styles';
import type { AccessDomainsController } from './access-domains.controller';
import { AccessCopyField } from './access-fields.view';

export function AccessDomainsView({ domains }: { domains: AccessDomainsController }) {
  const m = useMessages('organizationProfile').access;
  const form = domains.domainForm;
  const domainInput = useRef<HTMLInputElement>(null);
  const verificationTitle = useRef<HTMLHeadingElement>(null);
  const { ref, ...nameField } = form.register('name');
  const mergedRef = useMergeRefs([ref, domainInput]);

  return (
    <>
      <Dialog.Root
        open={domains.addingDomain}
        onOpenChange={domains.onDomainOpenChange}
      >
        <Dialog.Popup initialFocus={domainInput}>
          <Card.Root renderBranding={false}>
            <Card.Header>
              <Card.Title>{m.addDomainTitle}</Card.Title>
              <Card.Description>{m.addDomainDescription}</Card.Description>
            </Card.Header>
            <Card.Banner
              role='alert'
              color='negative'
            >
              {form.error}
            </Card.Banner>
            <Card.Content
              render={
                <Form
                  id={form.id}
                  onSubmit={form.handleSubmit}
                />
              }
            >
              <Field.Root
                disabled={form.isSubmitting}
                invalid={form.fields.name.feedback?.type === 'error'}
              >
                <Field.Label>{m.domain}</Field.Label>
                <Input
                  ref={mergedRef}
                  {...nameField}
                  placeholder={m.domainPlaceholder}
                />
                <Field.Feedback feedback={form.fields.name.feedback} />
              </Field.Root>
            </Card.Content>
            <Card.Footer>
              <Button
                variant='outline'
                color='neutral'
                disabled={form.isSubmitting}
                onClick={() => domains.onDomainOpenChange(false)}
              >
                {m.cancel}
              </Button>
              <SubmitButton
                form={form.id}
                isPending={form.isSubmitting}
                disabled={!form.canSubmit}
              >
                {m.add}
              </SubmitButton>
            </Card.Footer>
          </Card.Root>
        </Dialog.Popup>
      </Dialog.Root>
      <Dialog.Root
        open={domains.verifyingDomain !== null}
        onOpenChange={domains.onVerifyOpenChange}
      >
        <Dialog.Popup initialFocus={verificationTitle}>
          <Card.Root renderBranding={false}>
            <Card.Header>
              <Card.Title
                ref={verificationTitle}
                tabIndex={-1}
                xstyle={styles.connectionName}
              >
                {domains.verifyingDomain}
                <Badge color='warning'>{m.domainUnverified}</Badge>
              </Card.Title>
            </Card.Header>
            <Card.Banner
              role='alert'
              color='negative'
            >
              {domains.verificationError ?? (domains.verificationMissing ? m.notVerified : undefined)}
            </Card.Banner>
            <Card.Content>
              <Field.Description>{m.verifyDescription}</Field.Description>
              <DataList.Root divided={false}>
                <DataList.Item>
                  <DataList.Label>{m.recordType}</DataList.Label>
                  <DataList.Value>
                    <Badge color='neutral'>TXT</Badge>
                  </DataList.Value>
                </DataList.Item>
                <DataList.Item>
                  <DataList.Label>{m.host}</DataList.Label>
                  <DataList.Value>
                    <Badge color='neutral'>{domains.dnsRecord?.name ?? domains.verifyingDomain}</Badge>
                  </DataList.Value>
                </DataList.Item>
              </DataList.Root>
              <AccessCopyField
                label={m.value}
                hideLabel
                value={domains.dnsRecord?.value ?? ''}
              />
            </Card.Content>
            <Card.Footer>
              <Button
                variant='outline'
                color='neutral'
                disabled={domains.isVerifying}
                onClick={() => domains.onVerifyOpenChange(false)}
              >
                {m.close}
              </Button>
              <SubmitButton
                type='button'
                isPending={domains.isVerifying}
                disabled={!domains.canCheckDomain}
                onClick={domains.onCheckDomain}
              >
                {m.check}
              </SubmitButton>
            </Card.Footer>
          </Card.Root>
        </Dialog.Popup>
      </Dialog.Root>
    </>
  );
}
