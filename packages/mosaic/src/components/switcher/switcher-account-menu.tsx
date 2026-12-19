'use client';

import type { ReactElement } from 'react';

import { Plus } from '../../icons/glyphs/plus';
import { Icon } from '../icon';
import { Menu } from '../menu';
import { RowAvatar } from './switcher-avatar';
import { styles } from './switcher-avatar.styles';

export interface SwitcherAccount {
  sessionId: string;
  name: string;
  /** Whatever the account is addressed by: username, email, phone, or wallet. */
  identifier: string;
  imageUrl?: string;
}

export interface SwitcherAccountMenuGroupProps {
  'aria-label': string;
  activeAccount: SwitcherAccount;
  otherAccounts: readonly SwitcherAccount[];
  onSwitchAccount?: (sessionId: string) => void;
}

/**
 * Every signed-in account as a radio group inside a `Menu.Popup`, the active one first and checked:
 * the menu is the full set of accounts rather than a list of somewhere else to go.
 */
export function SwitcherAccountMenuGroup({
  'aria-label': label,
  activeAccount,
  otherAccounts,
  onSwitchAccount,
}: SwitcherAccountMenuGroupProps): ReactElement {
  const activeSessionId = activeAccount.sessionId;
  return (
    <Menu.RadioGroup
      aria-label={label}
      value={activeSessionId}
      // Picking what is already picked does nothing, so the active item only closes the menu.
      onValueChange={id => {
        if (id !== activeSessionId) {
          onSwitchAccount?.(id);
        }
      }}
    >
      <SwitcherAccountMenuItem account={activeAccount} />
      {otherAccounts.map(account => (
        <SwitcherAccountMenuItem
          key={account.sessionId}
          account={account}
        />
      ))}
    </Menu.RadioGroup>
  );
}

function SwitcherAccountMenuItem({ account }: { account: SwitcherAccount }): ReactElement {
  return (
    <Menu.RadioItem
      // Named by its identifier, like the active account's row, so the two read as the same kind.
      label={account.identifier}
      value={account.sessionId}
      closeOnClick
    >
      <Menu.Media>
        <RowAvatar
          name={account.name}
          imageUrl={account.imageUrl}
          shape='circle'
          size='fit'
          xstyle={styles.compact}
        />
      </Menu.Media>
      <Menu.Label>{account.identifier}</Menu.Label>
      <Menu.RadioItemIndicator />
    </Menu.RadioItem>
  );
}

export interface SwitcherAddAccountMenuItemProps {
  label: string;
  onClick: () => void;
}

export function SwitcherAddAccountMenuItem({ label, onClick }: SwitcherAddAccountMenuItemProps): ReactElement {
  return (
    <Menu.Item
      label={label}
      onClick={onClick}
    >
      <Menu.Media>
        <Icon glyph={Plus} />
      </Menu.Media>
      <Menu.Label>{label}</Menu.Label>
    </Menu.Item>
  );
}
