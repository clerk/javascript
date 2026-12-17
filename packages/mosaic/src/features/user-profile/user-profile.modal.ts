import { defineModalSurface } from '../../modals/define-modal-surface';
import { pageParts } from '../profile-pages/profile-pages.layout';
import type { UserProfileModalOptions } from './user-profile.modal.types';

export const userProfileModal = defineModalSurface<UserProfileModalOptions>({
  id: 'userProfile',
  variant: 'profile',
  canBeInUrl: true,
  load: () => import('./user-profile.modal-content'),
  key: 'modal.user-profile',
  initialParts: options => pageParts(options?.page),
});
