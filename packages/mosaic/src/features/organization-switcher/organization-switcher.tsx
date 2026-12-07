'use client';

import type { ReactElement } from 'react';

import { useComponentMountedTelemetry } from '../../hooks/use-component-mounted-telemetry';
import type { OrganizationSwitcherProps } from '../switcher/switcher';
import { SwitcherContent } from '../switcher/switcher';
import { organizationSwitcherTelemetry, switcherMenuTelemetry } from '../switcher/switcher.telemetry';

export type { OrganizationSwitcherProps };

/**
 * The active organization's avatar, and the menu behind it: switch organization or back to the
 * personal account, join a suggested or invited one, create one, invite members, and open the
 * organization's settings. It reads the active session and organization from Clerk, so it takes no
 * data. It renders `fallback` until Clerk answers, and nothing at all when nobody is signed in or the
 * instance has organizations turned off. It is `<Switcher mode='organization' />`.
 *
 * @example
 * ```tsx
 * import { OrganizationSwitcher } from '@clerk/nextjs/preview';
 *
 * <OrganizationSwitcher />
 * ```
 *
 * @example
 * `hidePersonal` leaves the personal account out of the list, so only organizations can be picked.
 * ```tsx
 * <OrganizationSwitcher hidePersonal />
 * ```
 *
 * @example
 * `createOrganizationUrl` routes to a page of your own instead of opening Clerk's modal. `afterSelectOrganizationUrl`
 * is where switching organization lands, and takes a `:param` template, a plain path, or a function. Set
 * `organizationProfileUrl` on `MosaicProvider`'s `profile` to route Settings to a page of your own.
 * ```tsx
 * <OrganizationSwitcher
 *   createOrganizationUrl='/orgs/new'
 *   afterSelectOrganizationUrl='/orgs/:slug'
 *   afterSelectPersonalUrl='/dashboard'
 * />
 * ```
 *
 * @example
 * `customMenuItems` adds your own rows beside Settings, each one either an `onClick` action or an
 * `href` link. The profile's own pages are set on `MosaicProvider`'s `profile`.
 * ```tsx
 * <OrganizationSwitcher
 *   customMenuItems={[{ id: 'docs', label: 'Documentation', icon: <BookIcon />, href: 'https://example.com/docs' }]}
 * />
 * ```
 */
export function OrganizationSwitcher(props: OrganizationSwitcherProps = {}): ReactElement {
  useComponentMountedTelemetry('OrganizationSwitcher', {
    ...switcherMenuTelemetry(props),
    ...organizationSwitcherTelemetry(props),
  });

  return (
    <SwitcherContent
      {...props}
      mode='organization'
    />
  );
}
