import React from 'react';

import { ToastProvider } from './components/toast/toast';
import { createOrganizationModal } from './features/create-organization/create-organization.modal';
import { inviteMembersModal } from './features/invite-members/invite-members.modal';
import { organizationProfileModal } from './features/organization-profile/organization-profile.modal';
import { profileModal } from './features/profile/profile.modal';
import type { MosaicProfile } from './features/profile-pages/use-mosaic-profile';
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
  children: React.ReactNode;
  /** Reading direction that arrow-key navigation follows. Set it to match the page's `dir`. Defaults to `ltr`. */
  direction?: TextDirection;
  /** Per-name icon glyph overrides, applied to every `<Icon>` below this provider. */
  icons?: MosaicIconOverrides;
  /** Locale and strings for everything Mosaic renders; see `MosaicLocalization`. */
  localization?: MosaicLocalization;
  /** Features still being tried out. Their names and behavior can change in any release. */
  experimental?: MosaicExperimental;
  /** The profile `UserButton`, `OrganizationSwitcher`, `UserProfile` and `OrganizationProfile` share: its shape, and the options it takes. */
  profile?: MosaicProfile;
  /**
   * Routing options that define how we should interact with the URL. By default `window.location` is
   * used, define `adapter` to make reads and/or writes go through your own router. Define `keyPrefix`
   * to control what query/hash param keys start with, and `modals` if you want the built in modal state
   * to be reflected in the URL.
   */
  routing?: RoutingOptions;
}

// Exported Mosaic components annotate a React return type on purpose. The package sets
// `jsxImportSource: '@emotion/react'`, so an inferred return leaks Emotion's `JSX.Element` into the
// published `.d.ts`, which React 19 consumers reject as a JSX element type.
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
