import React from 'react';

import { ToastProvider } from './components/toast/toast';
import { createOrganizationModal } from './features/create-organization/create-organization.modal';
import { inviteMembersModal } from './features/invite-members/invite-members.modal';
import { organizationProfileModal } from './features/organization-profile/organization-profile.modal';
import { profileModal } from './features/profile/profile.modal';
import type { MosaicProfile } from './features/profile-pages/profile-pages.types';
import { MosaicProfileProvider } from './features/profile-pages/use-mosaic-profile';
import { userProfileModal } from './features/user-profile/user-profile.modal';
import type { MosaicExperimental } from './hooks/use-mosaic-experimental';
import { MosaicExperimentalProvider } from './hooks/use-mosaic-experimental';
import { MosaicNowProvider } from './hooks/use-now';
import type { MosaicIconOverrides } from './icons/overrides';
import { MosaicIconsProvider } from './icons/overrides';
import type { MosaicLocalization } from './localization';
import { MosaicLocalizationProvider, resolveLocalization } from './localization';
import type { ModalSurfaces } from './modals/modal.types';
import { ModalHost } from './modals/modal-host';
import type { TextDirection } from './primitives/direction-provider';
import { DirectionProvider } from './primitives/direction-provider';
import { OwnerRegistryProvider } from './routing/owner-registry';
import type { RoutingOptions } from './routing/router-adapter';
import { RoutingConfigProvider } from './routing/router-adapter';

export interface MosaicProviderProps {
  /** Your app, or the part of it that renders Clerk's UI components. */
  children: React.ReactNode;
  /**
   * The reading direction arrow-key navigation follows. Set it to match your page's `dir`.
   *
   * @default 'ltr'
   */
  direction?: TextDirection;
  /** Icons to use in place of the built-in ones, by name, in every component below the provider. */
  icons?: MosaicIconOverrides;
  /** The locale, and any text to use in place of the built-in strings, for every component below the provider. */
  localization?: MosaicLocalization;
  /** Features still being tried out. Their names and behavior can change in any release. */
  experimental?: MosaicExperimental;
  /**
   * How profiles behave across your app: whether the account and organization pages open as one
   * profile, the options every `UserProfile` and `OrganizationProfile` starts from, and your own
   * profile page URLs. A prop set on a profile component wins over these.
   */
  profile?: MosaicProfile;
  /**
   * How Clerk's UI components read and write the URL. By default they use `window.location`. Set
   * `adapter` to go through your framework's router, `keyPrefix` to choose how their query and hash
   * params are named, and `modals` to keep open modals in the URL.
   */
  routing?: RoutingOptions;
}

// Exported Mosaic components annotate a React return type on purpose. The package sets
// `jsxImportSource: '@emotion/react'`, so an inferred return leaks Emotion's `JSX.Element` into the
// published `.d.ts`, which React 19 consumers reject as a JSX element type.
/**
 * Wraps the part of your app that uses Clerk's UI components. It sets their language, icons,
 * reading direction and routing, and the profile options they share.
 *
 * @example
 * ```tsx
 * <UIProvider localization={localization} routing={{ adapter }}>
 *   <App />
 * </UIProvider>
 * ```
 */
export function MosaicProvider({
  children,
  direction,
  icons,
  localization,
  experimental,
  profile = defaultProfile,
  routing,
}: MosaicProviderProps): React.ReactElement {
  const iconsValue = React.useMemo(() => icons ?? {}, [icons]);
  const localizationValue = React.useMemo(() => resolveLocalization(localization), [localization]);
  const [now] = React.useState(() => new Date());
  const newProfiles = experimental?.newProfiles;
  const newCreateOrganization = experimental?.newCreateOrganization;
  const newInviteMembers = experimental?.newInviteMembers;
  const experimentalValue = React.useMemo(
    () => ({ newProfiles, newCreateOrganization, newInviteMembers }),
    [newProfiles, newCreateOrganization, newInviteMembers],
  );

  return (
    <DirectionProvider direction={direction}>
      <MosaicIconsProvider value={iconsValue}>
        <MosaicLocalizationProvider value={localizationValue}>
          <MosaicNowProvider value={now}>
            <MosaicExperimentalProvider value={experimentalValue}>
              <MosaicProfileProvider value={profile}>
                <ToastProvider>
                  <RoutingConfigProvider
                    adapter={routing?.adapter}
                    keyPrefix={routing?.keyPrefix}
                    modals={routing?.modals}
                  >
                    <OwnerRegistryProvider>
                      <ModalHost surfaces={modalSurfaces}>{children}</ModalHost>
                    </OwnerRegistryProvider>
                  </RoutingConfigProvider>
                </ToastProvider>
              </MosaicProfileProvider>
            </MosaicExperimentalProvider>
          </MosaicNowProvider>
        </MosaicLocalizationProvider>
      </MosaicIconsProvider>
    </DirectionProvider>
  );
}

const defaultProfile: MosaicProfile = {};
const modalSurfaces: ModalSurfaces = [
  profileModal,
  userProfileModal,
  organizationProfileModal,
  createOrganizationModal,
  inviteMembersModal,
];
