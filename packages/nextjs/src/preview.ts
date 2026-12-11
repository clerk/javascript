/* eslint-disable import/export */
// The star export carries Mosaic's SignUp, Profile, UserProfile and OrganizationProfile. The named exports below
// replace them with the ones that have Next.js routing defaults, and a named export wins over a star export.
export * from '@clerk/mosaic/ui';
export { OrganizationProfile, Profile, SignUp, UserProfile } from './client-boundary/previewComponents';
export type {
  OrganizationProfileProps,
  ProfileProps,
  SignUpProps,
  UserProfileProps,
} from './client-boundary/previewComponents';
