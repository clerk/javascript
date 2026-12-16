/* eslint-disable max-lines -- Keep the switcher parts together; explicit provider memo inputs preserve stable context values. */
'use client';

import type { ReactElement, ReactNode } from 'react';
import React from 'react';

import { SubmitButton } from '../../components/button';
import { Icon } from '../../components/icon';
import { Menu } from '../../components/menu';
import { MiddleTruncate } from '../../components/middle-truncate';
import { scrollAreaViewport } from '../../components/scroll-area';
import { Spinner } from '../../components/spinner';
import { Switcher } from '../../components/switcher';
import { type SwitcherSurface, SwitcherSurfaceContext } from '../../components/switcher/switcher.context';
import { BadgedAvatar, RowAvatar } from '../../components/switcher/switcher-avatar';
import { SwitcherHeader } from '../../components/switcher/switcher-header';
import {
  SwitcherGroup,
  SwitcherItem,
  SwitcherItemContent,
  SwitcherItemDescription,
  SwitcherItemLabel,
  SwitcherItemMedia,
  SwitcherItemTrailing,
  SwitcherSeparator,
} from '../../components/switcher/switcher-item';
import type { SwitcherTriggerVariant } from '../../components/switcher/switcher-trigger';
import { VisuallyHidden } from '../../components/visually-hidden';
import type { IconComponent } from '../../icons/glyph';
import { Building } from '../../icons/glyphs/building';
import { Checkmark } from '../../icons/glyphs/checkmark';
import { ChevronRight } from '../../icons/glyphs/chevron-right';
import { Cog6Teeth } from '../../icons/glyphs/cog-6-teeth';
import { Plus } from '../../icons/glyphs/plus';
import { SignOut } from '../../icons/glyphs/sign-out';
import { SwitchAccount } from '../../icons/glyphs/switch-account';
import { UserCircle } from '../../icons/glyphs/user-circle';
import { UsersAddRight } from '../../icons/glyphs/users-add-right';
import { fill, plural, useLocale, useMessages } from '../../localization';
import { Button as HeadlessButton } from '../../primitives/button';
import type { PopoverProps } from '../../primitives/popover';
import { rtl } from '../../styles/rtl.styles';
import { applyOrder } from '../../utils/apply-order';
import type { SwitcherLayout } from './switcher.layout';
import { resolveSwitcherLayout } from './switcher.layout';
import { styles } from './switcher.styles';
import type {
  SwitcherBrandingProps,
  SwitcherBusyState,
  SwitcherCallbacks,
  SwitcherData,
  SwitcherMembership,
  SwitcherMenuItemId,
  SwitcherMenuProps,
  SwitcherMode,
  SwitcherModePriority,
  SwitcherSession,
  SwitcherTriggerBadge,
} from './switcher.types';
import { switcherBusyKeys } from './switcher.types';
import type { SwitcherMessages } from './switcher-surface';
import { surfaceForMode, useSwitcherMessages } from './switcher-surface';
import { useSwitcherTriggerController } from './switcher-trigger.controller';

// The data contract, the mode flags, and the menu item shapes live in `switcher.types`; they are
// what the model and the view agree on, so neither file owns them.
export type * from './switcher.types';
export type { SwitcherTriggerVariant };

type SwitcherContextValue = SwitcherData &
  SwitcherCallbacks &
  SwitcherBusyState &
  SwitcherBrandingProps &
  SwitcherMenuProps & { layout: SwitcherLayout };

// ─── Context ────────────────────────────────────────────────────────────────

const SwitcherContext = React.createContext<SwitcherContextValue | null>(null);

function useSwitcherContext(): SwitcherContextValue {
  const value = React.useContext(SwitcherContext);
  if (!value) {
    throw new Error('Switcher parts must be rendered inside <SwitcherRoot>');
  }
  return value;
}

/**
 * Splits the one in-flight action into the affordance that owns it and every one that must wait.
 * An affordance with no key of its own — a navigation, or a menu that only opens — owns nothing, so
 * it never spins, but it still waits.
 */
function useBusy(key?: string): { busy: boolean; disabled: boolean } {
  const { pendingKey } = useSwitcherContext();
  if (!pendingKey) {
    return { busy: false, disabled: false };
  }
  return { busy: pendingKey === key, disabled: pendingKey !== key };
}

type LeadSelection =
  | {
      kind: 'organization';
      name: string;
      imageUrl?: string;
      shape: 'square';
      organization: SwitcherMembership;
      user?: SwitcherSession;
    }
  | { kind: 'user'; name: string; imageUrl?: string; shape: 'circle'; badge?: SwitcherMembership }
  | { kind: 'none'; name: string; imageUrl?: string; shape: 'square' };

/**
 * What the surface leads with: named in the trigger and headed in the popup, so the two always
 * agree. An organization-led surface with no org and no personal account is no selection.
 */
type Messages = SwitcherMessages;

function leadSelection(
  { layout, activeOrganization, activeSession }: SwitcherContextValue,
  m: Messages,
): LeadSelection {
  if (layout.lead === 'organization' && activeOrganization) {
    return {
      kind: 'organization',
      name: activeOrganization.name,
      imageUrl: activeOrganization.imageUrl,
      shape: 'square',
      organization: activeOrganization,
      user: layout.userBadge ? activeSession : undefined,
    };
  }
  if (layout.lead === 'none') {
    return { kind: 'none', name: m.organizations.notSelected, shape: 'square' };
  }
  return {
    kind: 'user',
    name: activeSession.name,
    imageUrl: activeSession.imageUrl,
    shape: 'circle',
    badge: layout.lead === 'member' && activeOrganization ? activeOrganization : undefined,
  };
}

/** The organization a lead shows. */
function leadOrganization(lead: LeadSelection): SwitcherMembership | undefined {
  return lead.kind === 'organization' ? lead.organization : leadBadge(lead);
}

function leadBadge(lead: LeadSelection): SwitcherMembership | undefined {
  return lead.kind === 'user' ? lead.badge : undefined;
}

function leadUser(lead: LeadSelection): SwitcherSession | undefined {
  return lead.kind === 'organization' ? lead.user : undefined;
}

function joinDetails(...parts: Array<string | undefined>): string {
  return parts.filter(Boolean).join(' · ');
}

function membershipSubtitle(membership: SwitcherMembership, m: Messages, locale: string): string {
  const members =
    membership.membersCount === undefined
      ? undefined
      : plural(m.organizations.members, membership.membersCount, locale);
  return joinDetails(membership.planLabel, members);
}

function identifierAndRole(identifier: string | undefined, roleName: string | undefined): ReactNode {
  const details = joinDetails(identifier, roleName);
  if (!identifier || !roleName) {
    return details;
  }
  return <MiddleTruncate tail={details.length - identifier.length}>{details}</MiddleTruncate>;
}

function headerSubtitle(lead: LeadSelection, identifier: string, m: Messages, locale: string): ReactNode {
  if (lead.kind === 'organization') {
    return lead.user
      ? identifierAndRole(identifier, lead.organization.roleName)
      : membershipSubtitle(lead.organization, m, locale);
  }
  if (lead.kind === 'none') {
    // No selection is not the account, so it carries no identifier line.
    return '';
  }
  // An account with no name is titled by its identifier, and repeating it underneath says nothing.
  return identifierAndRole(identifier === lead.name ? undefined : identifier, lead.badge?.roleName);
}

// ─── Presentational leaves ──────────────────────────────────────────────────

/**
 * Renders `<button>` so a whole row is one click target. Rows with their own controls skip it.
 *
 * A row waiting on an action stays a button: swapping the host element out remounts the row, and
 * its avatar drops back to a blank placeholder while it re-resolves an image the browser already has.
 *
 * `focusableWhenDisabled` is what keeps a standing-down row in the tab order: the row that owns the
 * action stands down along with the rest, and the native attribute would drop it out just as its
 * spinner is announced, taking focus with it. The headless `Button` marks it `aria-disabled` and
 * drops the press instead.
 */
const rowButton = (disabled = false) => (
  <HeadlessButton
    disabled={disabled}
    focusableWhenDisabled
  />
);

// Focus stays on the row for the length of the action, so the row is what gets re-read when it
// changes. A decorative spinner changes nothing there and the wait passes in silence, so the
// indicator is named in its own right — the pairing `SubmitButton` makes, and the reason its
// pending state is spoken where this one was not.
function PendingSpinner() {
  const m = useSwitcherMessages();
  return (
    <Spinner
      label={m.organizations.pending}
      size='sm'
    />
  );
}

interface SwitcherRowProps {
  name: string;
  /**
   * Names the avatar where that differs from the row's own title: a session row is titled by its
   * identifier, but the mark stands for the person. The fallback holds this without painting it.
   *
   * @default name
   */
  avatarName?: string;
  imageUrl?: string;
  shape: 'circle' | 'square';
  /** Names the title element, for a control in the row that has to point at the organization it acts on. */
  labelId?: string;
  active?: boolean;
  onSelect?: () => void;
  trailing?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
}

/** One selectable row: personal account, organization, suggestion, invitation, or another account. */
function SwitcherRow({
  name,
  avatarName = name,
  imageUrl,
  shape,
  labelId,
  active,
  onSelect,
  trailing,
  busy,
  disabled,
}: SwitcherRowProps) {
  // Selecting what is already selected does nothing, so the active row is not a button at all. A
  // row that is merely waiting stays one, disabled.
  const select = active ? undefined : onSelect;
  const waiting = Boolean(busy || disabled);

  return (
    <SwitcherItem
      // The check is decorative, so without this the active row reads like the ones you can switch to.
      aria-current={active ? 'true' : undefined}
      // Every row stands down `aria-disabled` together, so on its own that reads as unavailable
      // rather than as running. Carried beside the indicator below, the way `SubmitButton` pairs them.
      aria-busy={busy || undefined}
      render={select ? rowButton(waiting) : undefined}
      onClick={select}
    >
      <SwitcherItemMedia>
        <RowAvatar
          name={avatarName}
          imageUrl={imageUrl}
          shape={shape}
          size='fit'
          xstyle={styles.rowAvatar}
        />
      </SwitcherItemMedia>
      <SwitcherItemContent>
        <SwitcherItemLabel id={labelId}>{name}</SwitcherItemLabel>
      </SwitcherItemContent>
      {busy ? (
        <SwitcherItemTrailing>
          <PendingSpinner />
        </SwitcherItemTrailing>
      ) : trailing ? (
        <SwitcherItemTrailing>{trailing}</SwitcherItemTrailing>
      ) : active ? (
        <SwitcherItemTrailing>
          <Icon glyph={Checkmark} />
        </SwitcherItemTrailing>
      ) : null}
    </SwitcherItem>
  );
}

const asAnchor =
  (href: string) =>
  ({ children, ...props }: React.HTMLAttributes<HTMLElement>) => (
    <a
      href={href}
      {...props}
    >
      {children}
    </a>
  );

interface ActionRowProps {
  icon?: ReactNode;
  label: string;
  /** Where the row goes, for a row that leaves rather than acting. */
  href?: string;
  onClick?: () => void;
  /** Key from `switcherBusyKeys` when the action is one-shot; omitted for navigations. */
  busyKey?: string;
}

/** A bare action at the foot of a group ("Add account", "Sign out of all accounts"). */
function ActionRow({ icon, label, href, onClick, busyKey }: ActionRowProps) {
  const { busy, disabled } = useBusy(busyKey);

  return (
    <SwitcherItem
      // A link is the browser's navigation rather than one of the surface's one-shot actions, so it
      // has nothing to wait behind and never stands down.
      aria-busy={busy || undefined}
      render={href ? asAnchor(href) : rowButton(busy || disabled)}
      onClick={onClick}
    >
      <SwitcherItemMedia>{busy ? <PendingSpinner /> : icon}</SwitcherItemMedia>
      <SwitcherItemContent>
        <SwitcherItemLabel variant='interactive'>{label}</SwitcherItemLabel>
      </SwitcherItemContent>
    </SwitcherItem>
  );
}

// ─── Sections ───────────────────────────────────────────────────────────────

/** The lead: who you are signed in as, or the organization you are on. */
function Header() {
  const m = useSwitcherMessages();
  const locale = useLocale();
  const data = useSwitcherContext();
  const lead = leadSelection(data, m);
  const badge = leadBadge(lead) ?? leadUser(lead);

  return (
    <SwitcherHeader
      avatar={
        <RowAvatar
          name={lead.name}
          imageUrl={lead.imageUrl}
          shape={lead.shape}
          size='md'
        />
      }
      title={lead.name}
      titleBadge={
        badge ? (
          <>
            <RowAvatar
              name={badge.name}
              imageUrl={badge.imageUrl}
              shape={lead.shape === 'circle' ? 'square' : 'circle'}
              size='fit'
              xstyle={styles.titleBadge}
            />
            <VisuallyHidden>{badge.name}</VisuallyHidden>
          </>
        ) : undefined
      }
      description={headerSubtitle(lead, data.activeSession.identifier, m, locale)}
    />
  );
}

interface MembershipRowProps {
  membership: SwitcherMembership;
  active: boolean;
  onSelect?: () => void;
}

// Hooks cannot run inside a `.map`, so each row is its own component to read its own busy state.
function MembershipRow({ membership, active, onSelect }: MembershipRowProps) {
  const { busy, disabled } = useBusy(switcherBusyKeys.selectOrganization(membership.organizationId));

  return (
    <SwitcherRow
      shape='square'
      name={membership.name}
      imageUrl={membership.imageUrl}
      onSelect={onSelect}
      active={active}
      busy={busy}
      disabled={disabled}
    />
  );
}

/**
 * The personal account, which is what "no active organization" is. Listed alongside the
 * organizations so switching into one is not a one-way door: `null` is how you leave.
 *
 * Named for what it is among organizations rather than for the account, the way the existing
 * OrganizationSwitcher names it. The trigger and header name the account itself, since that is
 * what they are about.
 */
function PersonalRow() {
  const m = useSwitcherMessages();
  const data = useSwitcherContext();
  const selectOrganization = data.onSelectOrganization;
  const { busy, disabled } = useBusy(switcherBusyKeys.selectOrganization(null));

  if (data.hidePersonal) {
    return null;
  }

  return (
    <SwitcherRow
      name={m.organizations.personal}
      imageUrl={data.activeSession.imageUrl}
      shape='circle'
      active={!data.activeOrganization}
      onSelect={selectOrganization ? () => selectOrganization(null) : undefined}
      busy={busy}
      disabled={disabled}
    />
  );
}

/** The organizations the active account belongs to, in the order they come. */
function MembershipRows() {
  const data = useSwitcherContext();
  const selectOrganization = data.onSelectOrganization;
  const activeId = data.activeOrganization?.organizationId;

  return (
    <>
      {data.memberships.map(m => (
        <MembershipRow
          key={m.organizationId}
          membership={m}
          onSelect={selectOrganization ? () => selectOrganization(m.organizationId) : undefined}
          active={m.organizationId === activeId}
        />
      ))}
    </>
  );
}

interface PendingRowProps {
  busyKey: string;
  name: string;
  imageUrl?: string;
  actionLabel: string;
  onAccept?: () => void;
  /** Replaces the accept button when there is nothing left to do but wait. */
  note?: string;
}

/** An organization on offer: joined from its own trailing button rather than by clicking the row. */
function PendingRow({ busyKey, name, imageUrl, actionLabel, onAccept, note }: PendingRowProps) {
  const m = useSwitcherMessages();
  const { busy, disabled } = useBusy(busyKey);
  // The button reads the same on every offer and the organization it acts on is the label beside it,
  // so pressing tab through the list gives no way to tell them apart without this.
  const labelId = React.useId();

  return (
    <SwitcherRow
      shape='square'
      name={name}
      imageUrl={imageUrl}
      labelId={labelId}
      trailing={
        note ? (
          <SwitcherItemDescription>{note}</SwitcherItemDescription>
        ) : onAccept ? (
          // Every other affordance here swaps its icon for a spinner, but this one is a labelled
          // button, so the spinner goes inside it rather than taking the row's trailing edge — the
          // press and the thing that reports it stay the same element. `pendingKey` is already
          // spin-delayed by the container, so this asks for no second delay of its own.
          <SubmitButton
            type='button'
            variant='outline'
            color='neutral'
            size='sm'
            isPending={busy}
            pendingLabel={m.organizations.pending}
            spinDelay={{ delay: 0 }}
            disabled={disabled}
            aria-describedby={labelId}
            onClick={onAccept}
          >
            {actionLabel}
          </SubmitButton>
        ) : undefined
      }
    />
  );
}

/** What the active account has been asked to join but has not joined yet. */
function PendingRows() {
  const m = useSwitcherMessages();
  const data = useSwitcherContext();
  const acceptSuggestion = data.onAcceptSuggestion;
  const acceptInvitation = data.onAcceptInvitation;
  const selectOrganization = data.onSelectOrganization;

  // Accepting an invitation joins the organization, so an accepted one is an organization the surface
  // may already be showing. It stays listed only for as long as the membership list has yet to
  // catch up with it, which is what keeps it reachable in the meantime.
  const listed = new Set(data.memberships.map(m => m.organizationId));
  if (data.activeOrganization) {
    listed.add(data.activeOrganization.organizationId);
  }
  const invitations = data.invitations.filter(i => i.status === 'pending' || !listed.has(i.organizationId));

  return (
    <>
      {/* Invitations first: one is addressed to this account and joins on accept, where a
          suggestion only files a request. Same order as the existing OrganizationSwitcher. */}
      {invitations.map(i =>
        // Already joined, so it is an organization like any other: click the row to switch to it.
        i.status === 'accepted' ? (
          <MembershipRow
            key={i.id}
            membership={{
              kind: 'membership',
              organizationId: i.organizationId,
              name: i.organizationName,
              imageUrl: i.imageUrl,
            }}
            active={false}
            onSelect={selectOrganization ? () => selectOrganization(i.organizationId) : undefined}
          />
        ) : (
          <PendingRow
            key={i.id}
            busyKey={switcherBusyKeys.acceptInvitation(i.id)}
            name={i.organizationName}
            imageUrl={i.imageUrl}
            actionLabel={m.organizations.accept}
            onAccept={acceptInvitation ? () => acceptInvitation(i.id) : undefined}
          />
        ),
      )}
      {data.suggestions.map(s => (
        <PendingRow
          key={s.id}
          busyKey={switcherBusyKeys.acceptSuggestion(s.id)}
          name={s.name}
          imageUrl={s.imageUrl}
          actionLabel={m.organizations.join}
          // An accepted suggestion is waiting on an admin, so it reports rather than re-offers.
          note={s.status === 'accepted' ? m.organizations.requested : undefined}
          onAccept={acceptSuggestion ? () => acceptSuggestion(s.id) : undefined}
        />
      ))}
    </>
  );
}

/**
 * A signed-in account inside the accounts flyout: a radio item you pick to switch to, checked where
 * it is already the active one. Its organizations cannot be listed here — they are scoped to the
 * session that fetches them — so switching is all it offers.
 */
function SessionMenuItem({ session }: { session: SwitcherSession }) {
  return (
    <Menu.RadioItem
      // Named by its identifier, like the active account's row, so the two read as the same kind.
      label={session.identifier}
      value={session.sessionId}
      closeOnClick
    >
      <Menu.Media>
        <RowAvatar
          name={session.name}
          imageUrl={session.imageUrl}
          shape='circle'
          size='fit'
          xstyle={styles.rowAvatar}
        />
      </Menu.Media>
      <Menu.Label>{session.identifier}</Menu.Label>
      <Menu.RadioItemIndicator />
    </Menu.RadioItem>
  );
}

interface FlyoutRowProps {
  icon: IconComponent;
  label: string;
  busy?: boolean;
  children: ReactNode;
}

/** A row that opens a flyout of menu items beside the surface rather than acting itself. */
function FlyoutRow({ icon, label, busy = false, children }: FlyoutRowProps) {
  const { disabled } = useBusy();

  return (
    // It opens out of the popup, so the opposite side is the popup itself. Near the foot of the viewport
    // it grows up from the row's bottom rather than leaving the side. Where the viewport is too
    // narrow for either side — a phone — it goes above the row instead of under the card. Sideways it
    // clears the row but not the card, so it overlaps the card's edge by what is left of the row's inset.
    // Above the row there is nothing to overlap, so that gap is the plain one.
    <Menu.Root
      openOnHover
      placement='right-start'
      sideOffset={{ x: 4, y: 8 }}
      fallbackPlacements={['right-end', 'left-start', 'left-end', 'top-start', 'bottom-start']}
    >
      <Menu.Trigger
        aria-busy={busy || undefined}
        render={<SwitcherItem render={rowButton(disabled)} />}
      >
        <SwitcherItemMedia>{busy ? <PendingSpinner /> : <Icon glyph={icon} />}</SwitcherItemMedia>
        <SwitcherItemContent>
          <SwitcherItemLabel variant='interactive'>{label}</SwitcherItemLabel>
        </SwitcherItemContent>
        <SwitcherItemTrailing>
          <Icon
            glyph={ChevronRight}
            xstyle={rtl.mirror}
          />
        </SwitcherItemTrailing>
      </Menu.Trigger>
      <Menu.Popup>{children}</Menu.Popup>
    </Menu.Root>
  );
}

/**
 * The accounts affordance at the foot: a row that opens a flyout of every signed-in account, the
 * way to add one more, and the way to sign out of all of them.
 *
 * The flyout closes on pick, so the row itself carries the switch's spinner.
 */
function SwitchAccountRow() {
  const m = useMessages('userButton');
  const data = useSwitcherContext();
  const addAccount = data.onAddAccount;
  const signOutAll = data.onSignOutAll;
  const switchSession = data.onSwitchSession;
  const activeSessionId = data.activeSession.sessionId;
  const { pendingKey } = data;
  const busy =
    pendingKey === switcherBusyKeys.signOutAll() ||
    data.additionalSessions.some(s => pendingKey === switcherBusyKeys.switchSession(s.sessionId));

  return (
    <FlyoutRow
      icon={SwitchAccount}
      label={m.accounts.switch}
      busy={busy}
    >
      {/* The account it is on leads, checked: the flyout is the full set of accounts rather than
            a list of somewhere else to go. */}
      <Menu.RadioGroup
        aria-label={m.accounts.switch}
        value={activeSessionId}
        // Picking what is already picked does nothing, so the active item only closes the flyout.
        onValueChange={id => {
          if (id !== activeSessionId) {
            switchSession?.(id);
          }
        }}
      >
        <SessionMenuItem session={data.activeSession} />
        {data.additionalSessions.map(s => (
          <SessionMenuItem
            key={s.sessionId}
            session={s}
          />
        ))}
      </Menu.RadioGroup>
      {addAccount ? (
        <Menu.Item
          label={m.accounts.add}
          onClick={addAccount}
        >
          <Menu.Media>
            <Icon glyph={Plus} />
          </Menu.Media>
          <Menu.Label>{m.accounts.add}</Menu.Label>
        </Menu.Item>
      ) : null}
      {signOutAll ? (
        <>
          <Menu.Separator />
          <Menu.Item
            label={m.accounts.signOutAll}
            onClick={signOutAll}
          >
            <Menu.Media>
              <Icon
                glyph={SignOut}
                xstyle={rtl.mirror}
              />
            </Menu.Media>
            <Menu.Label>{m.accounts.signOutAll}</Menu.Label>
          </Menu.Item>
        </>
      ) : null}
    </FlyoutRow>
  );
}

/** Holds the organization list's place until its first page lands. */
function OrganizationListLoadingRow() {
  const m = useSwitcherMessages();
  return (
    // Plain text rather than a live region: it mounts with its copy already in it, so there is no
    // change for one to report, and the popup it lands in is read on open either way.
    <SwitcherItem>
      <SwitcherItemMedia>
        <Spinner size='sm' />
      </SwitcherItemMedia>
      <SwitcherItemContent>
        <SwitcherItemDescription>{m.organizations.loading}</SwitcherItemDescription>
      </SwitcherItemContent>
    </SwitcherItem>
  );
}

/** The organizations the active account can switch between. This is the group that scrolls. */
function OrganizationSection() {
  const m = useSwitcherMessages();
  const data = useSwitcherContext();
  const { showOrganizations } = data.layout;

  const actions: ReactNode[] = [];
  // eslint-disable-next-line react-hooks-js/refs -- The context also contains a paging ref; these reads use its plain view data.
  for (const action of data.layout.actions.organizationsFooter) {
    // eslint-disable-next-line react-hooks-js/refs -- The context also contains a paging ref; these reads use its plain view data.
    if (action === 'createOrganization' && data.onCreateOrganization) {
      actions.push(
        <ActionRow
          key='createOrganization'
          icon={<Icon glyph={Plus} />}
          label={m.manage.createOrganization}
          // eslint-disable-next-line react-hooks-js/refs -- The context also contains a paging ref; these reads use its plain view data.
          onClick={data.onCreateOrganization}
        />,
      );
    }
  }

  if (!showOrganizations && actions.length === 0) {
    return null;
  }

  return (
    <>
      <SwitcherSeparator />
      {/* `auto` rather than `stable`: a reserved gutter insets the rows whether or not the list
          overflows, so short lists would sit their avatars and icons off the edge the header and
          footer align to. */}
      <SwitcherGroup xstyle={[scrollAreaViewport('auto'), styles.scroll]}>
        {/* Memberships, invitations and suggestions are three separate requests landing at three
            different moments. Rendering each as it arrives walks the list in in stages, so the
            placeholder stands in for all of them until the last one is in. */}
        {showOrganizations ? (
          // eslint-disable-next-line react-hooks-js/refs -- The context also contains a paging ref; these reads use its plain view data.
          data.organizationsLoading ? (
            <OrganizationListLoadingRow />
          ) : (
            <>
              <PersonalRow />
              <MembershipRows />
              <PendingRows />
              {/* eslint-disable-next-line react-hooks-js/refs -- The context also contains a paging ref; these reads use its plain view data. */}
              {data.paging?.hasMore ? <div ref={data.paging.ref} /> : null}
            </>
          )
        ) : null}
        {/* Trails the rows rather than sitting at the foot of the surface: what it offers is one
            more of the organizations above it, not an action on the account. */}
        {actions}
      </SwitcherGroup>
    </>
  );
}

interface SettingsTarget {
  label: string;
  icon: IconComponent;
  onClick: () => void;
}

/** Settings: with more than one thing to manage it opens a menu of them, otherwise it opens the one. */
function SettingsRow({ targets }: { targets: SettingsTarget[] }) {
  const m = useSwitcherMessages();
  const [only] = targets;

  if (targets.length === 1 && only) {
    return (
      <ActionRow
        icon={<Icon glyph={Cog6Teeth} />}
        label={m.manage.settings}
        onClick={only.onClick}
      />
    );
  }

  return (
    <FlyoutRow
      icon={Cog6Teeth}
      label={m.manage.settings}
    >
      {targets.map(target => (
        <Menu.Item
          key={target.label}
          label={target.label}
          onClick={target.onClick}
        >
          <Menu.Media>
            <Icon glyph={target.icon} />
          </Menu.Media>
          <Menu.Label>{target.label}</Menu.Label>
        </Menu.Item>
      ))}
    </FlyoutRow>
  );
}

/** What Settings manages: the account wherever the account leads or badges it, and the lead's organization. */
function settingsTargets(data: SwitcherContextValue, lead: LeadSelection, m: Messages): SettingsTarget[] {
  const targets: SettingsTarget[] = [];
  if ((lead.kind !== 'organization' || leadUser(lead)) && data.onManageAccount) {
    targets.push({ label: m.manage.account, icon: UserCircle, onClick: data.onManageAccount });
  }
  if (leadOrganization(lead) && data.onManageOrganization) {
    targets.push({ label: m.manage.organization, icon: Building, onClick: data.onManageOrganization });
  }
  return targets;
}

/** One row the app can order: whatever it renders, and the id `menuItemOrder` places it by. */
interface MenuRow {
  id: SwitcherMenuItemId | (string & {});
  node: ReactNode;
}

/** What can be done about the lead (manage it, and invite to an organization that leads), and the app's own rows. */
function ManageSection() {
  const m = useSwitcherMessages();
  const data = useSwitcherContext();
  const targets = settingsTargets(data, leadSelection(data, m), m);

  const builtIn: MenuRow[] = [];
  for (const action of data.layout.actions.manage) {
    if (action === 'settings' && targets.length > 0) {
      builtIn.push({ id: 'settings', node: <SettingsRow targets={targets} /> });
    }
    if (action === 'inviteMembers' && data.onInviteMembers) {
      builtIn.push({
        id: 'inviteMembers',
        node: (
          <ActionRow
            icon={<Icon glyph={UsersAddRight} />}
            label={m.manage.invite}
            onClick={data.onInviteMembers}
          />
        ),
      });
    }
  }

  const custom: MenuRow[] = (data.customMenuItems ?? []).map(({ id, ...item }) => ({
    id,
    node: <ActionRow {...item} />,
  }));

  const builtInIds = new Set(builtIn.map(r => r.id));
  const rows = applyOrder<MenuRow>(
    data.menuItemOrder,
    [...builtIn.map(r => custom.find(c => c.id === r.id) ?? r), ...custom.filter(r => !builtInIds.has(r.id))],
    r => r.id,
  );

  if (rows.length === 0) {
    return null;
  }

  return (
    <>
      <SwitcherSeparator />
      <SwitcherGroup>
        {rows.map(r => (
          <React.Fragment key={r.id}>{r.node}</React.Fragment>
        ))}
      </SwitcherGroup>
    </>
  );
}

/** The actions that close out the surface. */
function Footer() {
  const m = useMessages('userButton');
  const data = useSwitcherContext();
  const signOutSession = data.onSignOutSession;
  const { sessionId } = data.activeSession;

  const rows: ReactNode[] = [];
  for (const action of data.layout.actions.footer) {
    // The only foot row that is not a plain action: it opens rather than doing, so it brings its
    // own element instead of an `ActionRow`'s props.
    if (action === 'switchAccount') {
      rows.push(<SwitchAccountRow key='switchAccount' />);
    }
    if (action === 'addAccount' && data.onAddAccount) {
      rows.push(
        <ActionRow
          key='addAccount'
          icon={<Icon glyph={Plus} />}
          label={m.accounts.add}
          onClick={data.onAddAccount}
        />,
      );
    }
    if (action === 'signOut' && signOutSession) {
      rows.push(
        <ActionRow
          key='signOut'
          icon={<Icon glyph={SignOut} />}
          label={m.accounts.signOut}
          onClick={() => signOutSession(sessionId, 'footer')}
          busyKey={switcherBusyKeys.signOutSession(sessionId, 'footer')}
        />,
      );
    }
  }

  if (rows.length === 0) {
    return null;
  }

  return (
    <>
      <SwitcherSeparator />
      <SwitcherGroup>{rows}</SwitcherGroup>
    </>
  );
}

// ─── Public parts ───────────────────────────────────────────────────────────

export interface SwitcherRootProps
  extends SwitcherData, SwitcherCallbacks, SwitcherBusyState, SwitcherBrandingProps, SwitcherMenuProps {
  children: ReactNode;
  mode?: SwitcherMode;
  modePriority?: SwitcherModePriority;
  surface?: SwitcherSurface;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  placement?: PopoverProps['placement'];
  sideOffset?: number;
}

/**
 * Owns the account/organization data + callbacks and forwards the popover's open state straight to
 * `Switcher.Root` — it does not keep a second controllable-state copy. Leaves consume
 * the data through context.
 */
export function SwitcherRoot(props: SwitcherRootProps): ReactElement {
  const {
    children,
    mode = 'combined',
    modePriority = 'organization',
    surface,
    open,
    defaultOpen,
    onOpenChange,
    placement,
    sideOffset,
    activeSession,
    activeOrganization,
    hasOrganizations,
    hidePersonal,
    organizationsLoading,
    memberships,
    suggestions,
    invitations,
    paging,
    additionalSessions,
    onSelectOrganization,
    onAcceptSuggestion,
    onAcceptInvitation,
    onSwitchSession,
    onSignOutSession,
    onSignOutAll,
    onManageOrganization,
    onInviteMembers,
    onManageAccount,
    onCreateOrganization,
    onAddAccount,
    renderBranding,
    pendingKey,
    customMenuItems,
    menuItemOrder,
  } = props;
  // Resolved here so the sections below never read `mode` again: which affordance lands in which
  // slot is settled once, in one table, rather than re-derived by each part that renders one.
  const contextValue = React.useMemo(() => {
    const data = {
      activeSession,
      activeOrganization,
      hasOrganizations,
      hidePersonal,
      organizationsLoading,
      memberships,
      suggestions,
      invitations,
      paging,
      additionalSessions,
      onSelectOrganization,
      onAcceptSuggestion,
      onAcceptInvitation,
      onSwitchSession,
      onSignOutSession,
      onSignOutAll,
      onManageOrganization,
      onInviteMembers,
      onManageAccount,
      onCreateOrganization,
      onAddAccount,
      renderBranding,
      pendingKey,
      customMenuItems,
      menuItemOrder,
    };
    return { ...data, layout: resolveSwitcherLayout(mode, modePriority, data) };
  }, [
    mode,
    modePriority,
    activeSession,
    activeOrganization,
    hasOrganizations,
    hidePersonal,
    organizationsLoading,
    memberships,
    suggestions,
    invitations,
    paging,
    additionalSessions,
    onSelectOrganization,
    onAcceptSuggestion,
    onAcceptInvitation,
    onSwitchSession,
    onSignOutSession,
    onSignOutAll,
    onManageOrganization,
    onInviteMembers,
    onManageAccount,
    onCreateOrganization,
    onAddAccount,
    renderBranding,
    pendingKey,
    customMenuItems,
    menuItemOrder,
  ]);

  return (
    <Switcher.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      placement={placement}
      sideOffset={sideOffset}
    >
      <SwitcherSurfaceContext.Provider value={surface ?? surfaceForMode(mode)}>
        <SwitcherContext.Provider value={contextValue}>{children}</SwitcherContext.Provider>
      </SwitcherSurfaceContext.Provider>
    </Switcher.Root>
  );
}

export interface SwitcherTriggerOptions {
  /**
   * Names the lead beside its avatar — the organization wherever one heads the trigger, no
   * selection when personal is hidden and none is active, the account otherwise. Turn it off for the avatar alone.
   *
   * @default true
   */
  showTriggerLabel?: boolean;
  /**
   * Carries the active organization's plan with the label: as a badge beside it on a condensed trigger,
   * and as text beneath it on a full one. Part of the label, so it needs `showTriggerLabel`: a plan
   * with nothing to qualify says nothing.
   * A function receives the active organization's ID where the surface shows one, including behind the account
   * with `modePriority='user'`, and the user's ID otherwise. It returns a badge with string `id` and `label` properties.
   * `label` is the plan's text, and a badge carries `id` as `data-badge-id`.
   * The badge is hidden for a null result, while pending, or if the function fails.
   *
   * @default true
   */
  triggerBadge?: SwitcherTriggerBadge;
}

/** The trigger: the lead's avatar, and what it is called. */
export function SwitcherTrigger({
  showTriggerLabel = true,
  triggerBadge = true,
  triggerVariant = 'condensed',
}: SwitcherTriggerOptions & { triggerVariant?: SwitcherTriggerVariant } = {}): ReactElement {
  const m = useSwitcherMessages();
  const data = useSwitcherContext();
  const lead = leadSelection(data, m);
  const { name, shape } = lead;
  const organization = leadOrganization(lead);
  const { badge } = useSwitcherTriggerController({
    kind: organization ? 'organization' : lead.kind,
    id: organization ? organization.organizationId : data.activeSession.userId,
    sessionId: data.activeSession.sessionId,
    triggerBadge,
    showTriggerLabel,
  });
  const planLabel =
    typeof triggerBadge === 'function' ? badge?.label : triggerBadge ? organization?.planLabel : undefined;
  const plan = typeof planLabel === 'string' ? planLabel : undefined;
  const user = leadUser(lead);
  const organizationBadge = leadBadge(lead);
  const isFull = triggerVariant === 'full';

  return (
    <Switcher.Trigger
      aria-label={fill(m.trigger.open, { name: user?.name ?? name })}
      avatar={
        <TriggerAvatar
          lead={lead}
          variant={showTriggerLabel ? triggerVariant : 'avatarOnly'}
        />
      }
      name={showTriggerLabel ? name : undefined}
      description={
        showTriggerLabel && isFull ? joinDetails(organizationBadge?.name ?? user?.name, plan) || undefined : undefined
      }
      badge={isFull ? undefined : plan}
      badgeId={isFull ? undefined : badge?.id}
      shape={shape}
      variant={triggerVariant}
    />
  );
}

function TriggerAvatar({
  lead,
  variant,
}: {
  lead: LeadSelection;
  variant: SwitcherTriggerVariant | 'avatarOnly';
}): ReactElement {
  const badge = leadBadge(lead) ?? leadUser(lead);
  if (variant !== 'condensed' && badge) {
    return (
      <BadgedAvatar
        name={lead.name}
        imageUrl={lead.imageUrl}
        badge={badge}
        size='sm'
        shape={lead.shape}
        focusRing={variant === 'avatarOnly'}
      />
    );
  }
  return (
    <RowAvatar
      name={lead.name}
      imageUrl={lead.imageUrl}
      shape={lead.shape}
      size={variant === 'condensed' ? 'fit' : 'sm'}
      focusRing={variant === 'avatarOnly'}
      xstyle={variant === 'condensed' ? styles.rowAvatar : undefined}
    />
  );
}

/** The popover surface: header, organizations, what can be done about the lead, and footer. */
export function SwitcherPopup(): ReactElement {
  const m = useSwitcherMessages();
  const { renderBranding } = useSwitcherContext();

  return (
    <Switcher.Popup
      aria-label={m.popup.label}
      renderBranding={renderBranding}
    >
      <Header />
      <OrganizationSection />
      <ManageSection />
      <Footer />
    </Switcher.Popup>
  );
}

export type SwitcherViewProps = Omit<SwitcherRootProps, 'children'> &
  SwitcherTriggerOptions & { triggerVariant?: SwitcherTriggerVariant };

/**
 * Presentational all-in-one: renders the trigger + popup from a single prop-driven call. The
 * connected, Clerk-backed `Switcher` lives in `switcher.tsx` and wraps this view.
 */
export function SwitcherView({
  showTriggerLabel,
  triggerBadge,
  triggerVariant,
  ...root
}: SwitcherViewProps): ReactElement {
  return (
    <SwitcherRoot {...root}>
      <SwitcherTrigger
        showTriggerLabel={showTriggerLabel}
        triggerBadge={triggerBadge}
        triggerVariant={triggerVariant}
      />
      <SwitcherPopup />
    </SwitcherRoot>
  );
}
