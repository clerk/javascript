import * as stylex from '@stylexjs/stylex';

import { ActionMenu } from '../../../components/action-menu';
import { Button } from '../../../components/button';
import { Icon } from '../../../components/icon';
import { Section } from '../../../components/section';
import { CheckmarkCircle } from '../../../icons/glyphs/checkmark-circle';
import { ExclamationCircle } from '../../../icons/glyphs/exclamation-circle';
import { Plus } from '../../../icons/glyphs/plus';
import { Trash } from '../../../icons/glyphs/trash';
import { XCircle } from '../../../icons/glyphs/x-circle';
import { useMessages } from '../../../localization';
import { mergeStyleProps, themeProps } from '../../../props';
import { styles } from './access.styles';
import type { AccessPolicy } from './access.types';
import type { AccessDomainsController } from './access-domains.controller';

export function AccessPolicyDomainsSection({
  domains,
  policy,
  disabled,
}: {
  domains: AccessDomainsController;
  policy: AccessPolicy;
  disabled: boolean;
}) {
  const m = useMessages('organizationProfile').access;
  const usesSso = policy.authentication === 'sso';
  const { addDomainRef, canVerifyDomain, onAddDomain, onRemoveDomain, onVerifyDomain, registerDomainTrigger } = domains;

  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Title>{policy.domains.length ? m.domains : m.target}</Section.Title>
          <Section.Actions xstyle={styles.headerActions}>
            <Button
              ref={addDomainRef}
              variant='outline'
              color='neutral'
              onClick={onAddDomain}
              disabled={disabled}
            >
              <Icon glyph={Plus} />
              {m.add}
            </Button>
          </Section.Actions>
        </Section.Header>
        <Section.Body xstyle={styles.domainBody}>
          {!policy.domains.length ? (
            <Section.Row xstyle={styles.domainRow}>
              <Section.Description>{m.noDomains}</Section.Description>
            </Section.Row>
          ) : (
            policy.domains.map(domain => {
              const showVerifyNotice = usesSso && !domain.verified && canVerifyDomain;

              return (
                <div
                  key={domain.name}
                  {...stylex.props(styles.domainEntry)}
                >
                  <Section.Row xstyle={[styles.domainRow, showVerifyNotice && styles.domainRowWithNotice]}>
                    <Section.Item xstyle={styles.domainItem}>
                      <Section.Label>{domain.name}</Section.Label>
                      <Section.Actions xstyle={[styles.headerActions, styles.domainActions]}>
                        <span {...stylex.props(styles.domainStatus)}>
                          <Icon
                            glyph={domain.affiliationVerified ? CheckmarkCircle : XCircle}
                            xstyle={domain.affiliationVerified && styles.verified}
                          />
                          {domain.affiliationVerified ? m.association : m.associationUnverified}
                        </span>
                        {usesSso ? (
                          <span {...stylex.props(styles.domainStatus)}>
                            <Icon
                              glyph={domain.verified ? CheckmarkCircle : XCircle}
                              xstyle={domain.verified && styles.verified}
                            />
                            {domain.verified ? m.verified : m.unverified}
                          </span>
                        ) : null}
                        <ActionMenu
                          label={m.actions}
                          triggerRef={registerDomainTrigger(domain.name)}
                          disabled={disabled}
                          actions={[
                            ...(usesSso && !domain.verified && canVerifyDomain
                              ? [{ label: m.verify, onClick: () => onVerifyDomain(domain.name) }]
                              : []),
                            {
                              label: m.remove,
                              icon: Trash,
                              color: 'negative',
                              onClick: () => onRemoveDomain(domain.name),
                            },
                          ]}
                        />
                      </Section.Actions>
                    </Section.Item>
                  </Section.Row>
                  {showVerifyNotice ? (
                    <div {...mergeStyleProps(themeProps('access-domain-notice'), stylex.props(styles.domainNotice))}>
                      <div {...stylex.props(styles.domainNoticeContent)}>
                        <Icon
                          glyph={ExclamationCircle}
                          xstyle={styles.domainNoticeIcon}
                        />
                        <span>{m.verifyNotice}</span>
                      </div>
                      <Button
                        variant='outline'
                        color='neutral'
                        size='sm'
                        disabled={disabled}
                        onClick={() => onVerifyDomain(domain.name)}
                      >
                        {m.verify}
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </Section.Body>
      </Section.Group>
    </Section.Root>
  );
}
