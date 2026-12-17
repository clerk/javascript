'use client';

import type { ReactElement } from 'react';

import { useMosaicProfile } from '../profile-pages/use-mosaic-profile';
import { useSwitcherController } from './switcher.controller';
import { useSwitcherModel } from './switcher.model';
import { useCustomPages, useOrganizationProfilePages, useUserProfilePages } from './switcher.pages';
import type { SwitcherProps } from './switcher.types';
import { SwitcherView } from './switcher.view';

/**
 * The signed-in user's avatar, and the menu behind it: switch Organization, switch or add an account,
 * open the profile, and sign out. `mode` narrows the menu to accounts or to Organizations. It reads the
 * active session and Organization from Clerk, so it takes no data. It renders `fallback` until Clerk
 * loads, and nothing at all when nobody is signed in. When Organizations are turned off for your app,
 * the menu lists accounts only, and `mode='organization'` renders nothing.
 *
 * Switching Organization or account, signing out, and accepting an invitation or suggestion each show
 * a spinner on the row and hold the other rows until they finish. Picking an
 * Organization, signing out of the last account or all accounts, and your own `onClick` rows close the
 * menu. Switching account and joining an Organization keep it open.
 *
 * @example
 * ```tsx
 * import { Switcher } from '@clerk/nextjs/preview';
 *
 * <Switcher />
 * ```
 *
 * @example
 * `mode` narrows the menu. `<UserButton />` and `<OrganizationSwitcher />` are the same as
 * `mode='user'` and `mode='organization'`.
 * ```tsx
 * <Switcher mode='user' />
 * <Switcher mode='organization' hidePersonal />
 * ```
 *
 * @example
 * `triggerVariant='condensed'` shows the active Organization's logo without the account's avatar
 * on it. It applies to the combined menu only.
 * ```tsx
 * <Switcher triggerVariant='condensed' />
 * ```
 *
 * @example
 * `afterSelectOrganizationUrl` is where switching Organization lands, and takes a `:param` template,
 * a plain path, or a function. `afterSwitchSessionUrl` is where switching account lands. Set
 * `userProfileUrl` and `organizationProfileUrl` on `<UIProvider>`'s `profile` to route **Settings** to
 * pages of your own.
 * ```tsx
 * <Switcher
 *   afterSelectOrganizationUrl='/orgs/:slug'
 *   afterSwitchSessionUrl='/dashboard'
 * />
 * ```
 *
 * @example
 * `fallback` holds the space while Clerk loads. Size it to the trigger to keep the row
 * it sits in from moving. Nothing renders once Clerk loads if nobody is signed in.
 * ```tsx
 * <Switcher fallback={<MyAvatarPlaceholder />} />
 * ```
 *
 * @example
 * `customMenuItems` adds your own rows beside Settings, each one either an `onClick` action or an
 * `href` link. The profile's own pages are set on `<UIProvider>`'s `profile`.
 * ```tsx
 * <Switcher
 *   customMenuItems={[
 *     { id: 'docs', label: 'Documentation', icon: <BookIcon />, href: 'https://example.com/docs' },
 *     { id: 'support', label: 'Contact support', icon: <ChatIcon />, onClick: () => openSupportChat() },
 *   ]}
 *   menuItemOrder={['docs', 'support', 'settings', 'inviteMembers']}
 * />
 * ```
 */
export function Switcher(props: SwitcherProps = {}): ReactElement | null {
  const {
    showTriggerLabel,
    triggerBadge,
    mode = 'combined',
    triggerVariant: requestedTriggerVariant,
    modePriority,
    customMenuItems,
    menuItemOrder,
    fallback,
    ...options
  } = props;
  const triggerVariant = mode === 'combined' ? (requestedTriggerVariant ?? 'full') : 'condensed';
  const profile = useMosaicProfile();
  const { userProfileProps, organizationProfileProps } = profile;
  // The portals must outlive the popover, so custom pages are bridged here rather than inside it.
  const userProfile = useCustomPages({
    items: userProfileProps?.customPages,
    order: userProfileProps?.pageOrder,
    builtInPages: useUserProfilePages(),
  });
  const organizationProfile = useCustomPages({
    items: organizationProfileProps?.customPages,
    order: organizationProfileProps?.pageOrder,
    builtInPages: useOrganizationProfilePages(),
  });
  const portals = (
    <>
      {userProfile.portals}
      {organizationProfile.portals}
    </>
  );
  const model = useSwitcherModel(options, {
    profile,
    bridgedCustomPages: {
      userProfile: userProfile.customPages,
      organizationProfile: organizationProfile.customPages,
    },
    menuMode: mode,
  });
  const controller = useSwitcherController(model, { mode, customMenuItems, menuItemOrder });

  if (controller.status === 'loading') {
    return (
      <>
        {fallback}
        {portals}
      </>
    );
  }

  // Signed out is an answer, so the placeholder goes too rather than promising a button.
  if (controller.status === 'hidden') {
    return <>{portals}</>;
  }

  const { status: _status, ...viewController } = controller;

  return (
    <>
      <SwitcherView
        {...viewController}
        showTriggerLabel={showTriggerLabel}
        triggerBadge={triggerBadge}
        triggerVariant={triggerVariant}
        modePriority={modePriority}
      />
      {portals}
    </>
  );
}
