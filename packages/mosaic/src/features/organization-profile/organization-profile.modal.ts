import { defineModalSurface } from '../../modals/define-modal-surface';
import { pageParts } from '../profile-pages/profile-pages.layout';
import type { OrganizationProfileModalOptions } from './organization-profile.modal.types';

export const organizationProfileModal = defineModalSurface<OrganizationProfileModalOptions>({
  id: 'organizationProfile',
  variant: 'profile',
  canBeInUrl: true,
  load: () => import('./organization-profile.modal-content'),
  key: 'modal.organization-profile',
  initialParts: options => pageParts(options?.page),
});
