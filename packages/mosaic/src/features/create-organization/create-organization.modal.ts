import { defineModalSurface } from '../../modals/define-modal-surface';
import type { CreateOrganizationModalOptions } from './create-organization.modal.types';

export const createOrganizationModal = defineModalSurface<CreateOrganizationModalOptions>({
  id: 'createOrganization',
  variant: 'card',
  load: () => import('./create-organization.modal-content'),
  path: '/modal/create-organization',
});
