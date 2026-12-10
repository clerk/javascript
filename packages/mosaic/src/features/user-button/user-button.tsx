'use client';

import type { ReactElement } from 'react';

import { useComponentMountedTelemetry } from '../../hooks/use-component-mounted-telemetry';
import type { UserButtonProps } from '../switcher/switcher';
import { SwitcherContent } from '../switcher/switcher';
import { customItemsTelemetry, switcherMenuTelemetry } from '../switcher/switcher.telemetry';

export type { UserButtonProps };

/**
 * The signed-in user's avatar, and the account menu behind it: switch or add an account, open the
 * profile, and sign out. It never lists an organization, even when one is active. It is
 * `<Switcher mode='user' />`; use `<Switcher />` for accounts and organizations in one menu.
 *
 * @example
 * ```tsx
 * import { UserButton } from '@clerk/nextjs/preview';
 *
 * <UserButton afterSwitchSessionUrl='/dashboard' />
 * ```
 */
export function UserButton(props: UserButtonProps = {}): ReactElement {
  useComponentMountedTelemetry('UserButton', { ...customItemsTelemetry(props), ...switcherMenuTelemetry(props) });

  return (
    <SwitcherContent
      {...props}
      mode='user'
    />
  );
}
