import type { OrganizationProfileGeneralPanelProps } from './organization-profile.types';
import { OrganizationProfileDangerSection } from './organization-profile-danger-section/organization-profile-danger-section';
import { OrganizationProfileGeneralPanelView } from './organization-profile-general-panel.view';
import { useOrganizationProfileOrganizationModel } from './organization-profile-organization.model';
import { OrganizationProfileProfileSection } from './organization-profile-profile-section/organization-profile-profile-section';

/**
 * The General page of `<OrganizationProfile />` on its own: a titled panel with the active organization's profile
 * and danger sections. Pass sections as `children` to choose which ones it shows and in what order. The panel
 * renders nothing when no organization is active.
 *
 * @example
 * ```tsx
 * <OrganizationProfileGeneralPanel />
 * ```
 *
 * @example
 * ```tsx
 * <OrganizationProfileGeneralPanel>
 *   <OrganizationProfileProfileSection />
 *   <OrganizationProfileDangerSection afterLeaveOrganizationUrl='/organizations' />
 * </OrganizationProfileGeneralPanel>
 * ```
 */
export function OrganizationProfileGeneralPanel({ children }: OrganizationProfileGeneralPanelProps) {
  const model = useOrganizationProfileOrganizationModel();
  if (model.status === 'hidden') {
    return null;
  }
  return (
    <OrganizationProfileGeneralPanelView>
      {children ?? (
        <>
          <OrganizationProfileProfileSection />
          <OrganizationProfileDangerSection />
        </>
      )}
    </OrganizationProfileGeneralPanelView>
  );
}
