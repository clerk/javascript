import type { ReactNode } from 'react';

import type { SwitcherSlot } from './switcher.layout';

// ─── Data contract ──────────────────────────────────────────────────────────
// Session-backed, discriminated resource rows. 1:1 with `useSwitcherModel()`'s output, so the
// model and the view agree on a shape neither one owns.

export interface SwitcherSession {
  sessionId: string;
  userId: string;
  name: string;
  /** Whatever the account is addressed by: username, email, phone, or wallet. */
  identifier: string;
  imageUrl?: string;
}

export interface SwitcherMembership {
  kind: 'membership';
  organizationId: string;
  name: string;
  imageUrl?: string;
  membersCount?: number;
  planLabel?: string;
  /** The signed-in user's role in this organization, as Clerk names it. */
  roleName?: string;
}

export interface SwitcherSuggestion {
  kind: 'suggestion';
  id: string;
  organizationId: string;
  name: string;
  imageUrl?: string;
  /** `accepted` is awaiting approval, so it lists but cannot be joined again. */
  status: 'pending' | 'accepted';
}

export interface SwitcherInvitation {
  kind: 'invitation';
  id: string;
  organizationId: string;
  organizationName: string;
  imageUrl?: string;
  /** `accepted` is already a membership, so it lists as one rather than offering to be accepted. */
  status: 'pending' | 'accepted';
}

/** Feeds one more page into a list as its foot scrolls into view. */
export interface SwitcherPaging {
  ref: (element: HTMLElement | null) => void;
  hasMore: boolean;
}

export interface SwitcherData {
  activeSession: SwitcherSession;
  /**
   * The active organization, described whole rather than found in `memberships`, so the surface
   * names it while the list it belongs to is still loading. `null` means none is active: the
   * personal account when one exists, and no selection otherwise.
   */
  activeOrganization: SwitcherMembership | null;
  /**
   * Explicit; do not derive from `memberships.length`. Answered before the lists are fetched, so
   * the surface knows whether to carry an organization section at all without waiting on them.
   */
  hasOrganizations: boolean;
  /**
   * There is no personal account to return to, so the organizations are all there is.
   * Withholds the personal row rather than standing it down: this is not a switch that is
   * momentarily unavailable, it is a personal account that does not exist here.
   */
  hidePersonal?: boolean;
  /**
   * A first page is still in flight, so the organization rows stand in as one placeholder rather than
   * appearing a list at a time.
   */
  organizationsLoading?: boolean;
  memberships: SwitcherMembership[];
  suggestions: SwitcherSuggestion[];
  invitations: SwitcherInvitation[];
  paging?: SwitcherPaging;
  /**
   * The other signed-in accounts. Only sessions: an account's organizations are scoped to the
   * session that fetches them, so they are unknowable until it is the active one.
   */
  additionalSessions: SwitcherSession[];
}

/** All optional. An unhandled action hides (or de-activates) the affordance it drives. */
export interface SwitcherCallbacks {
  /**
   * Acts on the active account; another account's organizations are unreachable until you switch.
   * `null` selects the personal account, which is how an account leaves an organization.
   */
  onSelectOrganization?: (organizationId: string | null) => void;
  onAcceptSuggestion?: (suggestionId: string) => void;
  onAcceptInvitation?: (invitationId: string) => void;
  onSwitchSession?: (sessionId: string) => void;
  onSignOutSession?: (sessionId: string, from: SwitcherSlot) => void;
  onSignOutAll?: () => void;
  onManageOrganization?: () => void;
  onInviteMembers?: () => void;
  onManageAccount?: () => void;
  onCreateOrganization?: () => void;
  onAddAccount?: () => void;
}

export type SwitcherMode = 'combined' | 'user' | 'organization';

export type SwitcherModePriority = 'organization' | 'user';

/** Whether the surface signs itself with Clerk's mark. */
export interface SwitcherBrandingProps {
  /**
   * Signs the foot of the popup with "Secured by Clerk". An instance that has paid the branding off
   * carries none of it, so this follows `displayConfig.branded` rather than being on for everyone.
   *
   * @default true
   */
  renderBranding?: boolean;
}

export interface SwitcherBusyState {
  /**
   * Key of the single in-flight action (see `switcherBusyKeys`), or `null`/absent when idle. The
   * affordance that owns it spins; every other one is disabled so a second action cannot start.
   */
  pendingKey?: string | null;
}

/**
 * Stable keys naming which affordance owns the single in-flight action. Shared by the connected
 * container (which sets `pendingKey`) and the view (which matches against it).
 */
export const switcherBusyKeys = {
  selectOrganization: (organizationId: string | null) => `select-org:${organizationId ?? 'personal'}`,
  switchSession: (sessionId: string) => `switch:${sessionId}`,
  signOutSession: (sessionId: string, from: SwitcherSlot) => `sign-out:${from}:${sessionId}`,
  signOutAll: () => 'sign-out-all',
  acceptSuggestion: (suggestionId: string) => `accept-suggestion:${suggestionId}`,
  acceptInvitation: (invitationId: string) => `accept-invitation:${invitationId}`,
} as const;

// ─── Menu items ─────────────────────────────────────────────────────────────

/**
 * A built-in row of the group your own rows join, named by the id `menuItemOrder` knows it by.
 * `settings` manages the lead, and `inviteMembers` invites to an organization that leads. The
 * organizations above and the account rows at the foot keep their own order.
 */
export type SwitcherMenuItemId = 'settings' | 'inviteMembers';

interface SwitcherMenuItemBase {
  /** Identifies the row, for `menuItemOrder`. `'settings'` or `'inviteMembers'` replaces that built-in row. */
  id: string;
  /** The row's text. */
  label: string;
  /** An icon shown before the label. */
  icon?: ReactNode;
}

/** An action of your own, beside Settings. */
export interface SwitcherMenuAction extends SwitcherMenuItemBase {
  /** Runs when the row is clicked, after the menu closes. */
  onClick: () => void;
  href?: never;
}

/** A row of your own, beside Settings, that leaves for somewhere else. */
export interface SwitcherMenuLink extends SwitcherMenuItemBase {
  /** Where the row goes. */
  href: string;
  onClick?: never;
}

export type SwitcherMenuItem = SwitcherMenuAction | SwitcherMenuLink;

/** The app's own rows, beside Settings, and the order that group runs in. */
export interface SwitcherMenuProps {
  /**
   * Your own rows, added after Clerk's rows in the section with **Settings**. Each one either runs
   * `onClick`, closing the menu first, or is a link to `href`. An item whose `id` is `'settings'` or
   * `'inviteMembers'` replaces that built-in row in its place.
   */
  customMenuItems?: SwitcherMenuItem[];
  /**
   * The order of the rows in the section with **Settings**, by id: `'settings'`, `'inviteMembers'`, or
   * one of your `customMenuItems` ids. Rows you leave out follow in their usual order. An id for a row
   * that isn't shown is ignored.
   */
  menuItemOrder?: (SwitcherMenuItemId | (string & {}))[];
}

export type SwitcherTriggerBadgeOptions = { kind: 'user' | 'organization'; id: string };

export type SwitcherTriggerBadge =
  | boolean
  | ((options: SwitcherTriggerBadgeOptions) => Promise<{ id: string; label: string } | null>);
