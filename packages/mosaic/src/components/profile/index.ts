/**
 * A surface you navigate: a column of destinations beside the page each one opens.
 *
 * ```tsx
 * <Profile.Root value={page} onValueChange={setPage}>
 *   <Profile.Title>User profile</Profile.Title>
 *   <Profile.Nav>
 *     <Profile.NavItem value='account' icon={<Icon glyph={UserCircle} />}>Account</Profile.NavItem>
 *   </Profile.Nav>
 *   <Profile.Content>
 *     <Profile.ContentPanel value='account'>…</Profile.ContentPanel>
 *   </Profile.Content>
 * </Profile.Root>
 * ```
 */
export * as Profile from './profile.parts';
export type {
  ProfileContentPanelProps,
  ProfileContentProps,
  ProfileElevation,
  ProfileNavGroupProps,
  ProfileNavItemProps,
  ProfileNavProps,
  ProfileRootProps,
  ProfileTitleProps,
} from './profile';
export type { ProfileSearchPage, ProfileSearchTarget } from './profile-search';
export type { SearchTargetProps } from './profile-search-target';
export { SearchTarget } from './profile-search-target';
