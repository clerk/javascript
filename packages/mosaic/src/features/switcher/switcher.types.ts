import type {
  OrganizationSwitcherProps as ClerkOrganizationSwitcherProps,
  UserButtonProps as ClerkUserButtonProps,
} from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { SwitcherTriggerVariant } from '../../components/switcher/switcher-trigger';
import type { SwitcherSlot } from './switcher.layout';

type SwitcherBaseProps = SwitcherTriggerOptions &
  SwitcherMenuProps & {
    /** Rendered while Clerk loads. Nothing renders once Clerk loads if nobody is signed in. */
    fallback?: ReactNode;
  };

type OrganizationSwitcherFallbackProps = Omit<SwitcherBaseProps, 'fallback'> & {
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk loads if nobody is signed in, or if
   * Organizations are turned off for your app.
   */
  fallback?: ReactNode;
};

type CombinedSwitcherProps = SwitcherBaseProps &
  SwitcherModelOptions & {
    /**
     * How the button shows the account when an Organization is active. `'full'` shows the
     * Organization's logo with the account's avatar on it, at a larger size, and names the account and
     * the Plan beneath the name. `'condensed'` shows the leading avatar alone, with the Plan as a badge
     * beside the name. Applies only when `showTriggerLabel` is `true`.
     *
     * @default 'full'
     */
    triggerVariant?: SwitcherTriggerVariant;
    /**
     * Which one the button and the menu's header lead with when an Organization is active. When set to
     * `'user'`, the button shows the account's avatar with the Organization's logo on it, and names the
     * Organization beneath the account's name. With `triggerVariant='condensed'`, it shows the account's
     * avatar and name without the Organization's logo or name.
     *
     * @default 'organization'
     */
    modePriority?: SwitcherModePriority;
  };

export type UserButtonProps = SwitcherBaseProps & UserSwitcherModelOptions;

export type OrganizationSwitcherProps = OrganizationSwitcherFallbackProps & OrganizationSwitcherModelOptions;

/**
 * What the menu lists, and the options that apply to it. A mode chosen at runtime takes only the props
 * every mode shares. **Settings** opens the profile set by `profile` on `<UIProvider>`.
 */
export type SwitcherProps =
  | ({
      /**
       * What the menu lists. `'combined'` lists the accounts and their Organizations. `'user'` lists
       * accounts only, like `<UserButton />`, even when an Organization is active. `'organization'`
       * lists Organizations and the personal account, like `<OrganizationSwitcher />`.
       *
       * @default 'combined'
       */
      mode?: 'combined';
    } & CombinedSwitcherProps)
  | ({ mode: 'user'; triggerVariant?: never; modePriority?: never } & UserButtonProps)
  | ({ mode: 'organization'; triggerVariant?: never; modePriority?: never } & OrganizationSwitcherProps)
  | ({ mode: SwitcherMode } & SwitcherBaseProps & {
        [K in keyof SwitcherModelOptions | 'triggerVariant' | 'modePriority']?: never;
      });

type CreateOrganizationMode =
  | {
      /** Full URL or path of your own create-organization page. Setting it routes there instead of opening Clerk's modal. */
      createOrganizationUrl: string;
      /** How **Create organization** opens. You don't need to set it: it's `'navigation'` when `createOrganizationUrl` is set and `'modal'` otherwise. */
      createOrganizationMode?: 'navigation';
    }
  | {
      /** Full URL or path of your own create-organization page. Setting it routes there instead of opening Clerk's modal. */
      createOrganizationUrl?: never;
      /** How **Create organization** opens. You don't need to set it: it's `'navigation'` when `createOrganizationUrl` is set and `'modal'` otherwise. */
      createOrganizationMode?: 'modal';
    };

export type SwitcherModelOptions = OrganizationSwitcherModelOptions & UserSwitcherModelOptions;

export type UserSwitcherModelOptions = {
  /**
   * Full URL or path of your sign-in page, opened by **Add account**. Also the base for the page of a
   * pending session task, such as choosing an Organization, after switching account.
   *
   * @default your app's sign-in URL
   */
  signInUrl?: ClerkUserButtonProps['signInUrl'];
  /**
   * Full URL or path to navigate to after switching to another signed-in account. Defaults to the
   * after-switch URL set in your app's settings in the Clerk Dashboard. When neither is set, the page stays where it is. If the
   * account has a pending session task, such as choosing an Organization, the user goes there first.
   */
  afterSwitchSessionUrl?: ClerkUserButtonProps['afterSwitchSessionUrl'];
};

export type OrganizationSwitcherModelOptions = CreateOrganizationMode & {
  /**
   * Full URL or path to navigate to after switching to an Organization. Takes a path with `:param`
   * placeholders filled from the Organization, such as `/orgs/:slug`, or a function that receives the
   * Organization and returns a URL. When unset, the page stays where it is.
   */
  afterSelectOrganizationUrl?: ClerkOrganizationSwitcherProps['afterSelectOrganizationUrl'];
  /**
   * Full URL or path to navigate to after switching to the personal account. Takes a path with
   * `:param` placeholders filled from the user, such as `/users/:id`, or a function that receives the
   * user and returns a URL. When unset, the page stays where it is.
   */
  afterSelectPersonalUrl?: ClerkOrganizationSwitcherProps['afterSelectPersonalUrl'];
  /**
   * Full URL or path to navigate to after creating an Organization from this menu. Takes `:param`
   * placeholders or a function, like `afterSelectOrganizationUrl`. Defaults to the URL set in your
   * app's settings in the Clerk Dashboard. Applies only when `createOrganizationUrl` is unset.
   */
  afterCreateOrganizationUrl?: ClerkOrganizationSwitcherProps['afterCreateOrganizationUrl'];
  /**
   * When set to `true`, skips the step that invites members after the user creates an Organization.
   * When unset, it skips the step only when the Organization can't have more than one member. Applies
   * only when `createOrganizationUrl` is unset.
   */
  skipInvitationScreen?: ClerkOrganizationSwitcherProps['skipInvitationScreen'];
  /**
   * When set to `true`, leaves the personal account out of the list, so only Organizations can be
   * picked. The personal account is always hidden when your app requires every user to be in an
   * Organization.
   *
   * @default false
   */
  hidePersonal?: ClerkOrganizationSwitcherProps['hidePersonal'];
};

export interface SwitcherTriggerOptions {
  /**
   * When set to `true`, shows a name beside the avatar in the button: the active Organization's, or
   * the account's (or **Personal account**) when the button shows no Organization. When set to
   * `false`, the button shows the avatar alone.
   *
   * @default true
   */
  showTriggerLabel?: boolean;
  /**
   * The active Organization's Plan, shown with the button's name: as a badge beside it on a condensed
   * button, and as text beneath it on a full one. The menu shows it too, as a badge beside the active
   * Organization's name in the list. When set to `true`, shows the Plan once Clerk provides
   * one. Pass a function to supply your own: it receives `{ kind, id }` for the Organization the button
   * shows, including behind the account when `modePriority` is `'user'`, or for the user when it shows
   * none. It resolves to `{ id, label }`, where `label` is the text shown and `id` lands on the badge as
   * `data-badge-id`, or to `null` for none. The button shows it only when `showTriggerLabel` is `true`;
   * the menu shows it either way. While the function runs, the last result for the same user or
   * Organization stays, and nothing shows if there's none yet or the function fails. Set to `false` to
   * turn it off in both places.
   *
   * @default true
   */
  triggerBadge?: SwitcherTriggerBadge;
}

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
  /** Runs when the user selects the row, after the menu closes. */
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
