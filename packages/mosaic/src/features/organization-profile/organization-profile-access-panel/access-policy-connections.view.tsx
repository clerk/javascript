import * as stylex from '@stylexjs/stylex';

import { Button } from '../../../components/button';
import { Icon } from '../../../components/icon';
import { Cog6Teeth } from '../../../icons/glyphs/cog-6-teeth';
import { Plus } from '../../../icons/glyphs/plus';
import { X } from '../../../icons/glyphs/x';
import { useMessages } from '../../../localization';
import { styles } from './access.styles';
import type { AccessPolicyEditorData, ConnectionKind } from './access.types';
import { AccessSelect } from './access-fields.view';
import type { AccessPolicyController } from './access-policy.controller';

export function PolicySsoConnections({
  policy,
  data,
  onSetup,
  onManage,
}: {
  policy: AccessPolicyController;
  data: AccessPolicyEditorData;
  onSetup: (kind: ConnectionKind) => void;
  onManage: (id: string) => void;
}) {
  const m = useMessages('organizationProfile').access;
  const { form, registerAddSso, ssoRemoval } = policy;
  const values = form.values;

  return (
    <div {...stylex.props(styles.inset)}>
      {values.ssoConnectionIds.map(id => (
        <div
          key={id}
          {...stylex.props(styles.connectionRow)}
        >
          <div {...stylex.props(styles.connectionControl)}>
            <AccessSelect
              label={m.connections}
              hideLabel={id !== values.ssoConnectionIds[0]}
              provider={data.connections.find(item => item.id === id)?.configuration.provider}
              value={id}
              items={data.connections
                .filter(item => item.kind === 'sso' && (item.id === id || !values.ssoConnectionIds.includes(item.id)))
                .map(item => ({
                  value: item.id,
                  label: item.configuration.name,
                  provider: item.configuration.provider,
                }))}
              onChange={next => policy.onReplaceSso(id, next)}
              disabled={form.isSubmitting}
            />
          </div>
          <Button
            variant='outline'
            color='neutral'
            shape='square'
            aria-label={m.manage}
            onClick={() => onManage(id)}
            disabled={form.isSubmitting}
          >
            <Icon
              glyph={Cog6Teeth}
              xstyle={styles.connectionAction}
            />
          </Button>
          <Button
            ref={ssoRemoval.registerTrigger(id)}
            shape='square'
            aria-label={m.remove}
            variant='outline'
            color='neutral'
            disabled={form.isSubmitting}
            onClick={() => policy.onRemoveSso(id)}
          >
            <Icon
              glyph={X}
              xstyle={styles.connectionAction}
            />
          </Button>
        </div>
      ))}
      {values.ssoConnectionIds.length === 0 && policy.availableSsoConnections.length > 0 ? (
        <AccessSelect
          label={m.connections}
          placeholder={m.selectConnection}
          value={null}
          items={policy.availableSsoConnections.map(connection => ({
            value: connection.id,
            label: connection.configuration.name,
            provider: connection.configuration.provider,
          }))}
          onChange={policy.onAttachSso}
          disabled={form.isSubmitting}
        />
      ) : null}
      <Button
        xstyle={styles.fit}
        ref={registerAddSso}
        aria-label={m.addConnection}
        variant='outline'
        color='neutral'
        onClick={() => onSetup('sso')}
        disabled={form.isSubmitting}
      >
        <Icon glyph={Plus} />
        {m.add}
      </Button>
    </div>
  );
}

export function PolicyDirectory({
  policy,
  data,
  onSetup,
  onManage,
}: {
  policy: AccessPolicyController;
  data: AccessPolicyEditorData;
  onSetup: (kind: ConnectionKind) => void;
  onManage: (id: string) => void;
}) {
  const m = useMessages('organizationProfile').access;
  const { form, availableDirectoryConnections } = policy;
  const values = form.values;

  return (
    <div {...stylex.props(styles.inset)}>
      {values.directoryConnectionId || availableDirectoryConnections.length > 0 ? (
        <div {...stylex.props(styles.connectionRow)}>
          <AccessSelect
            label={m.directoryLabel}
            value={values.directoryConnectionId}
            provider={data.connections.find(item => item.id === values.directoryConnectionId)?.configuration.provider}
            items={availableDirectoryConnections.map(item => ({
              value: item.id,
              label: item.configuration.name,
              provider: item.configuration.provider,
            }))}
            onChange={id => policy.onSelectDirectory(id)}
            disabled={form.isSubmitting}
          />
          <Button
            variant='outline'
            color='neutral'
            shape='square'
            aria-label={m.manage}
            disabled={form.isSubmitting || !values.directoryConnectionId}
            onClick={() => onManage(values.directoryConnectionId ?? '')}
          >
            <Icon
              glyph={Cog6Teeth}
              xstyle={styles.connectionAction}
            />
          </Button>
        </div>
      ) : data.canCreateDirectory !== false ? (
        <Button
          variant='outline'
          color='neutral'
          xstyle={styles.fit}
          onClick={() => onSetup('directory')}
          disabled={form.isSubmitting}
        >
          <Icon glyph={Plus} />
          {m.addDirectory}
        </Button>
      ) : null}
    </div>
  );
}
