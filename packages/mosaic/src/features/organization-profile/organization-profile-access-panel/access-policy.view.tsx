import * as stylex from '@stylexjs/stylex';

import { SubmitButton } from '../../../components/button';
import { Field } from '../../../components/field';
import { Panel } from '../../../components/panel';
import { Radio } from '../../../components/radio';
import { Section } from '../../../components/section';
import { Switch } from '../../../components/switch';
import { useMessages } from '../../../localization';
import { Form } from '../../../primitives/form';
import { mergeStyleProps, themeProps } from '../../../props';
import type { AccessController } from './access.controller';
import { styles } from './access.styles';
import type { AccessPolicyEditorData } from './access.types';
import { AccessRadio } from './access-fields.view';
import type { AccessPolicyController } from './access-policy.controller';
import { PolicyDirectory, PolicySsoConnections } from './access-policy-connections.view';
import { AccessPolicyDomainsSection } from './access-policy-domains.view';

export type AccessPolicyViewController = Pick<AccessController, 'policy' | 'onSetup' | 'onManage'> & {
  data: AccessPolicyEditorData;
};

export function AccessPolicyView({ controller }: { controller: AccessPolicyViewController }) {
  const m = useMessages('organizationProfile').access;
  const { policy } = controller;
  const { form } = policy;
  const values = form.values;
  const usesSso = values.authentication === 'sso';

  return (
    <Panel.Root render={<div {...themeProps('organization-profile-access-panel')} />}>
      <Panel.Title>{values.id ? m.managePolicy : m.addPolicy}</Panel.Title>
      <Form
        id={form.id}
        onSubmit={form.handleSubmit}
        {...mergeStyleProps(themeProps('access-policy'), stylex.props(styles.stack))}
      >
        <Section.Error>{form.error}</Section.Error>
        {values.id && usesSso ? (
          <Section.Root>
            <Section.Group>
              <Section.Header>
                <Section.Title>{m.status}</Section.Title>
              </Section.Header>
              <Section.Body>
                <Section.Row xstyle={styles.statusRow}>
                  <Field.Root
                    orientation='horizontal'
                    disabled={form.isSubmitting}
                  >
                    <Switch
                      checked={values.status === 'active'}
                      onChange={event => policy.onStatusChange(event.target.checked)}
                    />
                    <Field.Label>{values.status === 'active' ? m.active : m.inactive}</Field.Label>
                  </Field.Root>
                </Section.Row>
              </Section.Body>
            </Section.Group>
          </Section.Root>
        ) : null}
        <AccessPolicyDomainsSection
          domains={policy.domains}
          policy={values}
          disabled={form.isSubmitting}
        />
        <PolicyAuthenticationSection controller={controller} />
        <PolicyEnrollmentSection controller={controller} />
      </Form>
    </Panel.Root>
  );
}

function PolicyAuthenticationSection({ controller }: { controller: AccessPolicyViewController }) {
  const m = useMessages('organizationProfile').access;
  const { data, policy } = controller;
  const { form } = policy;
  const values = form.values;
  const usesSso = values.authentication === 'sso';

  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Title>{m.authentication}</Section.Title>
        </Section.Header>
        <Section.Body>
          <div {...mergeStyleProps(themeProps('access-authentication'), stylex.props(styles.fields))}>
            {!data.canEditPolicyAuthentication ? (
              <Section.Label>{usesSso ? m.sso : m.defaultAuthentication}</Section.Label>
            ) : (
              <Radio.Group
                aria-label={m.authentication}
                value={values.authentication}
                disabled={form.isSubmitting}
                onValueChange={next => {
                  if (next === 'default' || next === 'sso') {
                    policy.onAuthenticationChange(next);
                  }
                }}
              >
                <AccessRadio
                  value='default'
                  label={m.defaultAuthentication}
                  description={m.defaultDescription}
                />
                <AccessRadio
                  value='sso'
                  label={m.sso}
                  description={m.ssoDescription}
                />
              </Radio.Group>
            )}
            {usesSso ? (
              <PolicySsoConnections
                policy={policy}
                data={data}
                onSetup={controller.onSetup}
                onManage={controller.onManage}
              />
            ) : null}
          </div>
        </Section.Body>
      </Section.Group>
    </Section.Root>
  );
}

function PolicyEnrollmentSection({ controller }: { controller: AccessPolicyViewController }) {
  const m = useMessages('organizationProfile').access;
  const { data, policy } = controller;
  const { form } = policy;
  const values = form.values;
  const usesSso = values.authentication === 'sso';
  const showDirectoryOption =
    values.enrollment === 'directory' ||
    Boolean(data.canCreateDirectory) ||
    policy.availableDirectoryConnections.length > 0;

  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Title>{m.enrollment}</Section.Title>
        </Section.Header>
        <Section.Body>
          <div {...mergeStyleProps(themeProps('access-enrollment'), stylex.props(styles.fields))}>
            <Radio.Group
              aria-label={m.enrollment}
              value={usesSso ? (values.enrollment === 'directory' ? 'directory' : 'automatic') : values.enrollment}
              onValueChange={next => {
                if (usesSso) {
                  if (next === 'automatic' || next === 'directory') {
                    policy.onEnrollmentChange(next);
                  }
                } else if (next === 'invitation' || next === 'automatic' || next === 'request') {
                  policy.onEnrollmentChange(next);
                }
              }}
              disabled={form.isSubmitting}
            >
              {usesSso ? (
                <>
                  <AccessRadio
                    value='automatic'
                    label={m.automatic}
                    description={m.automaticDescription}
                  />
                  {showDirectoryOption ? (
                    <AccessRadio
                      value='directory'
                      label={m.directory}
                      description={m.directoryDescription}
                    />
                  ) : null}
                </>
              ) : (
                <>
                  <AccessRadio
                    value='invitation'
                    label={m.invitation}
                    description={m.invitationDescription}
                  />
                  <AccessRadio
                    value='automatic'
                    label={m.automatic}
                    description={m.automaticDescription}
                  />
                  <AccessRadio
                    value='request'
                    label={m.request}
                    description={m.requestDescription}
                  />
                </>
              )}
            </Radio.Group>
            {usesSso && values.enrollment === 'directory' ? (
              <PolicyDirectory
                policy={policy}
                data={data}
                onSetup={controller.onSetup}
                onManage={controller.onManage}
              />
            ) : null}
          </div>
        </Section.Body>
      </Section.Group>
    </Section.Root>
  );
}

export function AccessPolicyFooter({ policy }: { policy: AccessPolicyController }) {
  const m = useMessages('organizationProfile').access;

  return (
    <>
      {policy.form.values.authentication === 'sso' ? (
        <SubmitButton
          type='button'
          variant='outline'
          color='neutral'
          isPending={policy.form.isSubmitting}
          disabled={!policy.canSaveDraft || policy.form.isSubmitting}
          onClick={policy.onSaveDraft}
        >
          {m.saveDraft}
        </SubmitButton>
      ) : null}
      <SubmitButton
        type='button'
        isPending={policy.form.isSubmitting}
        disabled={!policy.canActivate || policy.form.isSubmitting}
        onClick={policy.onActivate}
      >
        {policy.form.values.id ? m.save : m.activate}
      </SubmitButton>
    </>
  );
}
