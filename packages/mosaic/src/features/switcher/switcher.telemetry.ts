import type { ComponentMountedTelemetry } from '../../hooks/use-component-mounted-telemetry';
import type { OrganizationSwitcherProps, SwitcherProps } from './switcher';
import type { SwitcherMenuProps, SwitcherTriggerBadge } from './switcher.types';
import type { SwitcherTriggerOptions } from './switcher.view';

export function switcherTelemetry(props: SwitcherProps): ComponentMountedTelemetry {
  const mode = props.mode ?? 'combined';
  const telemetry = {
    mode,
    triggerVariant: mode === 'combined' ? (props.triggerVariant ?? 'full') : 'condensed',
    ...switcherMenuTelemetry(props),
  };
  if (props.mode === 'user') {
    return telemetry;
  }
  return { ...telemetry, ...organizationSwitcherTelemetry(props) };
}

export function switcherMenuTelemetry({
  showTriggerLabel = true,
  triggerBadge = true,
  customMenuItems = [],
  menuItemOrder,
}: SwitcherTriggerOptions & SwitcherMenuProps): ComponentMountedTelemetry {
  return {
    showTriggerLabel,
    triggerBadge: triggerBadgeKind(triggerBadge),
    customMenuItems: customMenuItems.length,
    menuItemOrder: menuItemOrder !== undefined,
  };
}

export function organizationSwitcherTelemetry({
  hidePersonal = false,
  skipInvitationScreen = false,
  createOrganizationUrl,
}: Pick<
  OrganizationSwitcherProps,
  'hidePersonal' | 'skipInvitationScreen' | 'createOrganizationUrl'
>): ComponentMountedTelemetry {
  return {
    hidePersonal,
    skipInvitationScreen,
    createOrganizationMode: createOrganizationUrl ? 'navigation' : 'modal',
  };
}

function triggerBadgeKind(badge: SwitcherTriggerBadge): string {
  if (typeof badge === 'function') {
    return 'custom';
  }
  return badge ? 'default' : 'off';
}

export function customItemsTelemetry({ customMenuItems = [] }: SwitcherMenuProps): ComponentMountedTelemetry {
  return customMenuItems.length > 0 ? { customItems: true } : {};
}
