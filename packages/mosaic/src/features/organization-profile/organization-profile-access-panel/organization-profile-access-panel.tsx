import type { ReactNode } from 'react';

import { Profile } from '../../../components/profile';
import { useAccessPanelController } from './organization-profile-access-panel.controller';
import type { OrganizationAccessModel, OrganizationAccessReadyModel } from './organization-profile-access-panel.types';
import { OrganizationProfileAccessPanelView } from './organization-profile-access-panel.view';

export interface OrganizationProfileAccessPanelProps {
  model: OrganizationAccessModel;
  fallback?: ReactNode;
}

export function OrganizationProfileAccessPanel({ model, fallback }: OrganizationProfileAccessPanelProps) {
  if (model.status === 'loading') {
    return <Profile.SubPage value={null}>{fallback ?? null}</Profile.SubPage>;
  }
  if (model.status === 'hidden') {
    return null;
  }
  return <AccessPanel model={model} />;
}

function AccessPanel({ model }: { model: OrganizationAccessReadyModel }) {
  const subPages = Profile.useSubPages();
  const controller = useAccessPanelController({ model, subPages });
  return <OrganizationProfileAccessPanelView {...controller} />;
}
