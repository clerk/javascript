import { useOrganizationProfileAccessPanelModel } from './organization-profile-access-panel.model';
import { AccessPanelSkeleton } from './organization-profile-access-panel.skeleton';
import { OrganizationProfileAccessPanelView } from './organization-profile-access-panel.view';

export function OrganizationProfileAccessPanel() {
  const model = useOrganizationProfileAccessPanelModel();

  switch (model.status) {
    case 'hidden':
      return null;
    case 'loading':
      return <AccessPanelSkeleton />;
    case 'ready':
      return <OrganizationProfileAccessPanelView data={model.data} />;
  }
}
