import type {
  OrganizationSwitcherModelOptions,
  UserSwitcherModelOptions,
} from '../../features/switcher/switcher.model';
import type { SwitcherMenuProps } from '../../features/switcher/switcher.types';
import type { SwitcherTriggerOptions } from '../../features/switcher/switcher.view';
import type { SwitcherMode, SwitcherTriggerVariant } from '../root/root';
import type { MountedSwitcherMenuItem, MountedSwitcherProps } from './mounted-switcher';

export const switcherAttributes = [
  'mode',
  'show-trigger-label',
  'trigger-badge',
  'trigger-variant',
  'sign-in-url',
  'after-switch-session-url',
  'after-select-organization-url',
  'after-select-personal-url',
  'after-create-organization-url',
  'create-organization-url',
  'hide-personal',
  'skip-invitation-screen',
] as const;

type Attribute = (typeof switcherAttributes)[number];

type AnySwitcherProps = SwitcherTriggerOptions &
  Omit<SwitcherMenuProps, 'customMenuItems'> &
  Partial<UserSwitcherModelOptions> &
  Partial<Omit<OrganizationSwitcherModelOptions, 'createOrganizationUrl' | 'createOrganizationMode'>> & {
    customMenuItems?: MountedSwitcherMenuItem[];
    mountFallback?: (el: HTMLDivElement) => void;
    unmountFallback?: (el: HTMLDivElement) => void;
    mode?: SwitcherMode;
    triggerVariant?: SwitcherTriggerVariant;
    createOrganizationUrl?: string;
    createOrganizationMode?: 'modal' | 'navigation';
  };

export function toSwitcherProps(
  attribute: (name: Attribute) => string | null,
  props: AnySwitcherProps,
): MountedSwitcherProps {
  const {
    mode = oneOf(attribute('mode'), ['combined', 'user', 'organization'] satisfies SwitcherMode[]),
    showTriggerLabel = flag(attribute('show-trigger-label')),
    triggerBadge = flag(attribute('trigger-badge')),
    triggerVariant = oneOf(attribute('trigger-variant'), ['full', 'condensed'] satisfies SwitcherTriggerVariant[]),
    signInUrl = text(attribute('sign-in-url')),
    afterSwitchSessionUrl = text(attribute('after-switch-session-url')),
    afterSelectOrganizationUrl = text(attribute('after-select-organization-url')),
    afterSelectPersonalUrl = text(attribute('after-select-personal-url')),
    afterCreateOrganizationUrl = text(attribute('after-create-organization-url')),
    createOrganizationUrl = text(attribute('create-organization-url')),
    createOrganizationMode: _derivedFromUrl,
    hidePersonal = flag(attribute('hide-personal')),
    skipInvitationScreen = flag(attribute('skip-invitation-screen')),
    ...shared
  } = props;
  const base = { ...shared, showTriggerLabel, triggerBadge };
  const user = { signInUrl, afterSwitchSessionUrl };
  const organizationOptions = {
    afterSelectOrganizationUrl,
    afterSelectPersonalUrl,
    afterCreateOrganizationUrl,
    hidePersonal,
    skipInvitationScreen,
  };
  const organization = createOrganizationUrl
    ? { ...organizationOptions, createOrganizationUrl, createOrganizationMode: 'navigation' as const }
    : organizationOptions;

  switch (mode) {
    case 'user':
      return { ...base, ...user, mode };
    case 'organization':
      return { ...base, ...organization, mode };
    case 'combined':
    case undefined:
      return { ...base, ...user, ...organization, triggerVariant, mode: 'combined' };
  }
}

function flag(value: string | null): boolean | undefined {
  return value === null ? undefined : value !== 'false';
}

function text(value: string | null): string | undefined {
  return value ?? undefined;
}

function oneOf<Value extends string>(value: string | null, values: Value[]): Value | undefined {
  return values.find(candidate => candidate === value);
}
