import type { SwitcherProps } from '../../features/switcher/switcher';
import type { ElementDefinition, Flat } from '../definition';
import { boolean, content, oneOf, property, string } from '../definition';

export const switcherDefinition: ElementDefinition<'Switcher'> = {
  tag: 'clerk-switcher',
  component: 'Switcher',
  props: {
    mode: oneOf(['combined', 'user', 'organization']),
    showTriggerLabel: boolean({ attribute: 'hide-trigger-label', inverted: true }),
    triggerBadge: boolean({ attribute: 'hide-trigger-badge', inverted: true }),
    triggerVariant: oneOf(['full', 'condensed']),
    menuItemOrder: property(),
    customMenuItems: property({ icon: true }),
    signInUrl: string(),
    afterSwitchSessionUrl: string(),
    afterSelectOrganizationUrl: string(),
    afterSelectPersonalUrl: string(),
    afterCreateOrganizationUrl: string(),
    createOrganizationUrl: string(),
    createOrganizationMode: oneOf(['modal', 'navigation']),
    hidePersonal: boolean(),
    skipInvitationScreen: boolean(),
    fallback: content(),
  },
  toProps: toSwitcherProps,
};

function toSwitcherProps({
  mode,
  triggerVariant,
  signInUrl,
  afterSwitchSessionUrl,
  afterSelectOrganizationUrl,
  afterSelectPersonalUrl,
  afterCreateOrganizationUrl,
  createOrganizationUrl,
  createOrganizationMode,
  hidePersonal,
  skipInvitationScreen,
  ...shared
}: Flat<SwitcherProps>): SwitcherProps {
  const user = { signInUrl, afterSwitchSessionUrl };
  const organization = {
    afterSelectOrganizationUrl,
    afterSelectPersonalUrl,
    afterCreateOrganizationUrl,
    hidePersonal,
    skipInvitationScreen,
    ...createOrganization(createOrganizationUrl, createOrganizationMode),
  };

  switch (mode) {
    case 'user':
      return { ...shared, ...user, mode };
    case 'organization':
      return { ...shared, ...organization, mode };
    case 'combined':
    case undefined:
      return { ...shared, ...user, ...organization, triggerVariant, mode: 'combined' };
  }
}

function createOrganization(
  url: string | undefined,
  mode: 'modal' | 'navigation' | undefined,
): { createOrganizationUrl: string; createOrganizationMode?: 'navigation' } | { createOrganizationMode?: 'modal' } {
  if (url) {
    return { createOrganizationUrl: url, createOrganizationMode: 'navigation' };
  }
  return mode === 'modal' ? { createOrganizationMode: mode } : {};
}
