import type { OrganizationProfileProps } from '../organization-profile/organization-profile.types';
import type { UserProfileProps } from '../user-profile/user-profile.types';

export interface CombinedProfileProps extends UserProfileProps {
  /**
   * Options for the Organization's pages: your own pages and their order, the API keys page, and
   * where leaving the Organization lands. `pageOrder` names the Organization's pages without the
   * `organization/` prefix, as in `['members', 'general']`.
   */
  organizationProfileProps?: Pick<
    OrganizationProfileProps,
    'customPages' | 'pageOrder' | 'apiKeysProps' | 'afterLeaveOrganizationUrl'
  >;
}

/**
 * Each mode takes its own options: `combined` the account's with the Organization's in
 * `organizationProfileProps`, `user` the account's, and `organization` the Organization's. A mode
 * chosen at runtime takes any mode's options, and the ones its mode has no use for do nothing.
 */
export type ProfileProps =
  | ({
      /**
       * Which pages the profile lists: `'combined'` the account's pages and then the active
       * Organization's, `'user'` the account's alone, `'organization'` the active Organization's alone.
       *
       * @default 'combined', or 'user' when `profile.combined` on `<UIProvider>` is `false`
       */
      mode?: 'combined';
    } & CombinedProfileProps)
  | ({ mode: 'user' } & UserProfileProps)
  | ({ mode: 'organization' } & OrganizationProfileProps);
