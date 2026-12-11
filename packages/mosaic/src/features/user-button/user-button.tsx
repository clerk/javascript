'use client';

import type { ReactElement } from 'react';

import { Switcher } from '../switcher/switcher';
import type { UserButtonProps } from '../switcher/switcher.types';

export type { UserButtonProps };

/**
 * The signed-in user's avatar, and the account menu behind it: switch or add an account, open the
 * profile, and sign out. It never lists an organization, even when one is active. Switching and adding
 * accounts appear only when your app allows more than one signed-in account. It renders `fallback`
 * until Clerk answers, and nothing at all when nobody is signed in. It is `<Switcher mode='user' />`;
 * use `<Switcher />` for accounts and organizations in one menu.
 *
 * @example
 * ```tsx
 * import { UserButton } from '@clerk/nextjs/preview';
 *
 * <UserButton afterSwitchSessionUrl='/dashboard' />
 * ```
 */
export function UserButton(props: UserButtonProps = {}): ReactElement {
  return (
    <Switcher
      {...props}
      mode='user'
    />
  );
}
