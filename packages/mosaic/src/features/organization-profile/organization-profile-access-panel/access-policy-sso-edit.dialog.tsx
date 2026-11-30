import { useRef } from 'react';

import { Button, SubmitButton } from '../../../components/button';
import { Card } from '../../../components/card';
import { Dialog } from '../../../components/dialog';
import { Flow } from '../../../components/flow';
import { useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { styles } from './access.styles';
import type { AccessConnection, AccessSsoSetupData } from './access.types';
import { ConnectionInput } from './access-connection-fields.view';
import { AccessConnectionTest } from './access-connection-test.view';
import { AccessCopyField } from './access-fields.view';
import { useAccessPolicySsoEditController } from './access-policy-sso-edit.controller';
import { AccessStepIndicator } from './access-step-indicator.view';

export function AccessPolicySsoEditDialog({
  data,
  connection,
  onClose,
}: {
  data: AccessSsoSetupData;
  connection: AccessConnection | null;
  onClose: () => void;
}) {
  if (!connection) {
    return null;
  }

  return (
    <AccessPolicySsoEditDialogContent
      key={connection.id}
      data={data}
      connection={connection}
      onClose={onClose}
    />
  );
}

function AccessPolicySsoEditDialogContent({
  data,
  connection,
  onClose,
}: {
  data: AccessSsoSetupData;
  connection: AccessConnection;
  onClose: () => void;
}) {
  const m = useMessages('organizationProfile').access;
  const nameInput = useRef<HTMLInputElement>(null);
  const controller = useAccessPolicySsoEditController({ data, connection, onClose });
  const settings = controller.step === 'settings';

  return (
    <Dialog.Root
      open
      onOpenChange={controller.onOpenChange}
    >
      <Dialog.Popup
        compactPlacement='center'
        initialFocus={nameInput}
      >
        <Card.Root
          size='lg'
          xstyle={styles.dialogCard}
          renderBranding={false}
        >
          <Card.Header>
            <Card.Title>{m.editSso}</Card.Title>
          </Card.Header>
          <Card.Banner
            role='alert'
            color='negative'
          >
            {controller.saveError}
          </Card.Banner>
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
                  <Flow.Step ids={['settings']}>
                    <Card.Content>
                      <ConnectionInput
                        inputRef={nameInput}
                        controller={current}
                        name='name'
                        label={m.name}
                      />
                      {current.form.values.provider === 'oidc' ? (
                        <AccessCopyField
                          label={m.redirectUri}
                          value={current.connection.redirectUri ?? ''}
                        />
                      ) : (
                        <>
                          <AccessCopyField
                            label={m.assertionConsumerService}
                            value={current.connection.signOnUrl ?? ''}
                          />
                          <AccessCopyField
                            label={m.entityId}
                            value={current.connection.audience ?? ''}
                          />
                        </>
                      )}
                    </Card.Content>
                  </Flow.Step>
                  <Flow.Step ids={['test']}>
                    <Card.Content>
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
                    </Card.Content>
                  </Flow.Step>
                </>
              )}
            </Flow.Root>
          </Form>
          <Card.Footer xstyle={styles.footer}>
            <AccessStepIndicator
              current={settings ? 1 : 2}
              total={2}
            />
            <Button
              fullWidth={false}
              variant='outline'
              color='neutral'
              disabled={controller.pending}
              onClick={settings ? () => controller.onOpenChange(false) : controller.onBack}
            >
              {m.back}
            </Button>
            <SubmitButton
              fullWidth={false}
              form={controller.form.id}
              isPending={controller.isSaving}
              disabled={settings ? !controller.canContinue : !controller.canSave}
            >
              {settings ? m.continue : m.saveConnection}
            </SubmitButton>
          </Card.Footer>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}
